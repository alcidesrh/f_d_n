<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Entity\BoletoAsiento;
use App\Entity\Empresa;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoPagoWeb;
use App\Entity\Enum\EstadoReembolso;
use App\Entity\Enum\TipoDevolucion;
use App\Entity\ModificacionCompra;
use App\Entity\PagoWeb;
use App\Entity\ReembolsoPago;
use App\Entity\Usuario;
use App\Venta\Boleto\DatosBoleto;
use App\Venta\EnLinea\Modificacion\MisCompras;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\Devolucion;
use App\Venta\Transaccion;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Money\Money;
use Psr\Log\LoggerInterface;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;

/**
 * Devoluciones de cobros con tarjeta (ADR-075): cuánto queda por devolver de
 * cada cobro (`ReglasReembolso`) y el reembolso que pide alguien con
 * `pago.reembolsar`. Solo sobre cobros del sistema (`PagoWeb` o
 * `ModificacionCompra`); lo demás se devuelve en el Business Center.
 *
 * El reembolso se reserva primero (`ReembolsoPago` enviado, con la compra
 * bloqueada, para que dos personas no devuelvan lo mismo) y se llama a la
 * pasarela fuera de la transacción. Si no respondió, la fila queda incierta
 * hasta que el detalle del cobro la muestre o alguien la marque como «no
 * salió» (`DevolucionIncierta`), también con la compra bloqueada.
 */
final class Reembolsos
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Transacciones $transacciones,
        private readonly Transaccion $transaccion,
        private readonly LoggerInterface $logger,
    ) {}

    /** El cobro del sistema con esa transacción, si lo hay. */
    public function cobro(string $transaccion): PagoWeb|ModificacionCompra|null
    {
        return $this->em->getRepository(PagoWeb::class)->findOneBy(["referenciaPasarela" => $transaccion])
            ?? $this->em->getRepository(ModificacionCompra::class)->findOneBy(["referenciaPasarela" => $transaccion]);
    }

    /** Empresa cuyo comercio cobró (en un ida y vuelta, la de la ida). */
    public function empresaDe(PagoWeb|ModificacionCompra $cobro): ?int
    {
        return $cobro instanceof PagoWeb ? $cobro->getEmpresa()?->getId() : MisCompras::empresaQueCobra($cobro->getBoletoVenta());
    }

    /** La compra del cobro: el pago mismo, o el de la venta que se modificó. */
    public function compraDe(PagoWeb|ModificacionCompra $cobro): ?PagoWeb
    {
        if ($cobro instanceof PagoWeb) {
            return $cobro;
        }

        return $this->em->createQueryBuilder()
            ->select("p")
            ->from(PagoWeb::class, "p")
            ->where("IDENTITY(p.boletoVenta) = :venta OR IDENTITY(p.boletoVentaRegreso) = :venta")
            ->setParameter("venta", $cobro->getBoletoVenta()->getId())
            ->setMaxResults(1)
            ->getQuery()
            ->getOneOrNullResult();
    }

    /** @return array{monto: Money, motivo: string} */
    public function tope(PagoWeb|ModificacionCompra $cobro): array
    {
        $monto = $cobro->getMonto();
        $cero = new Money(0, $monto->getCurrency());
        $devueltoCobro = $this->devuelto([(string) $cobro->getReferenciaPasarela()], $cero);
        $compra = $this->compraDe($cobro);
        if ($cobro->getEstado() !== EstadoPagoWeb::COMPLETADO || $compra === null) {
            return ReglasReembolso::tope($cobro->getEstado(), $monto, $devueltoCobro, $cero, $cero, $cero);
        }

        $ventas = array_values(array_filter([$compra->getBoletoVenta()?->getId(), $compra->getBoletoVentaRegreso()?->getId()]));
        /** @var list<ModificacionCompra> $modificaciones */
        $modificaciones = $ventas === [] ? [] : $this->em->createQueryBuilder()
            ->select("m")
            ->from(ModificacionCompra::class, "m")
            ->where("IDENTITY(m.boletoVenta) IN (:ventas) AND m.estado = :estado AND m.referenciaPasarela IS NOT NULL")
            ->setParameter("ventas", $ventas)
            ->setParameter("estado", EstadoPagoWeb::COMPLETADO)
            ->getQuery()
            ->getResult();

        // Lo cobrado de la compra: el pago y las modificaciones que cobraron.
        $cobrado = $compra->getEstado() === EstadoPagoWeb::COMPLETADO ? $compra->getMonto() : $cero;
        $transacciones = $compra->getEstado() === EstadoPagoWeb::COMPLETADO ? [(string) $compra->getReferenciaPasarela()] : [];
        foreach ($modificaciones as $m) {
            $cobrado = $cobrado->add($m->getMonto());
            $transacciones[] = (string) $m->getReferenciaPasarela();
        }
        $anulado = $ventas === [] ? 0 : (int) $this->em->createQueryBuilder()
            ->select("COALESCE(SUM(b.precio.monto), 0)")
            ->from(BoletoAsiento::class, "b")
            ->where("IDENTITY(b.boletoVenta) IN (:ventas) AND b.estado = :anulado")
            ->setParameter("ventas", $ventas)
            ->setParameter("anulado", EstadoBoletoAsiento::ANULADO)
            ->getQuery()
            ->getSingleScalarResult();

        return ReglasReembolso::tope(
            EstadoPagoWeb::COMPLETADO,
            $monto,
            $devueltoCobro,
            $cobrado,
            new Money($anulado, $monto->getCurrency()),
            $this->devuelto($transacciones, $cero),
        );
    }

    /**
     * Devuelve `$centavos` (en la moneda del cobro) del cobro `$transaccion`,
     * del comercio de la empresa.
     *
     * @throws VentaRechazada si no es un cobro del sistema, es de otra empresa o pasa del tope
     */
    public function reembolsar(Usuario $usuario, int $empresaId, string $transaccion, int $centavos, string $motivo): ReembolsoPago
    {
        $motivo = trim($motivo);
        if (mb_strlen($motivo) < 5) {
            throw new VentaRechazada("Escriba el motivo de la devolución.", "motivo_requerido");
        }
        if ($centavos <= 0) {
            throw new VentaRechazada("Indique cuánto devolver.", "monto_invalido");
        }

        [$filaId, $monto, $anularPrimero, $aPasarela] = $this->transaccion->ejecutar(function () use ($usuario, $empresaId, $transaccion, $centavos, $motivo): array {
            $cobro = $this->cobro($transaccion)
                ?? throw new VentaRechazada("Esta transacción no es de una compra del sistema: devuélvala desde el Business Center.", "sin_compra", 404);
            if ($this->empresaDe($cobro) !== $empresaId) {
                throw new VentaRechazada("La transacción no es del comercio de esa empresa.", "otra_empresa", 409);
            }
            $monto = new Money($centavos, $cobro->getMonto()->getCurrency());
            $compra = $this->compraDe($cobro);
            // Uno a la vez por compra: el tope cuenta lo que los demás ya reservaron.
            $this->em->lock($compra ?? $cobro, LockMode::PESSIMISTIC_WRITE);

            $tope = $this->tope($cobro);
            if ($monto->greaterThan($tope["monto"])) {
                throw new VentaRechazada(
                    sprintf("Puede devolver hasta %s. %s", DatosBoleto::importe($tope["monto"])["texto"] ?? "", $tope["motivo"]),
                    "tope_excedido",
                    422,
                    ["tope" => DatosBoleto::importe($tope["monto"])],
                );
            }
            $anular = ReglasReembolso::anularPrimero($monto, $cobro->getMonto(), $this->devuelto([$transaccion], new Money(0, $monto->getCurrency())));
            $fila = new ReembolsoPago(
                $this->em->getReference(Empresa::class, $empresaId),
                $transaccion,
                $compra,
                $cobro instanceof ModificacionCompra ? $cobro : null,
                $anular ? TipoDevolucion::ANULACION : TipoDevolucion::REEMBOLSO,
                $monto,
                $motivo,
                $usuario,
            );
            $this->em->persist($fila);
            $this->em->flush();

            // Una compra pagada en dólares se devuelve en dólares (con la tasa del cobro); la fila queda en quetzales.
            $aPasarela = $cobro instanceof PagoWeb ? $cobro->enMonedaCobrada($monto) : $monto;

            return [(int) $fila->getId(), $monto, $anular, $aPasarela];
        });

        try {
            $devolucion = $this->transacciones->devolver($empresaId, $transaccion, $aPasarela, $anularPrimero);
            $estado = $devolucion->aprobada ? EstadoReembolso::APROBADO : EstadoReembolso::RECHAZADO;
            $mensaje = $devolucion->mensaje;
        } catch (TransportExceptionInterface $e) {
            $devolucion = null;
            $estado = EstadoReembolso::INCIERTO;
            $mensaje = "La pasarela no respondió: revise las relacionadas de la transacción antes de volver a intentarlo.";
            $this->logger->critical("Reembolso {fila} de {transaccion}: sin respuesta de la pasarela ({error}).", ["fila" => $filaId, "transaccion" => $transaccion, "error" => $e->getMessage()]);
        } catch (VentaRechazada $e) {
            $devolucion = null;
            $estado = EstadoReembolso::RECHAZADO;
            $mensaje = $e->getMessage();
        }

        /** @var ReembolsoPago $fila */
        $fila = $this->em->find(ReembolsoPago::class, $filaId);
        $fila->cerrar($estado, $devolucion?->tipo ?? $fila->getTipo(), $devolucion?->referencia, $mensaje);
        $cobro = $this->cobro($transaccion);
        if ($estado === EstadoReembolso::APROBADO && $cobro !== null) {
            $this->siQuedoDevuelto($cobro, $fila);
        }
        $this->em->flush();
        $this->logger->notice("Reembolso {fila} de {transaccion} ({monto}) por {usuario}: {estado}.", [
            "fila" => $filaId,
            "transaccion" => $transaccion,
            "monto" => DatosBoleto::importe($monto)["texto"] ?? "",
            "usuario" => $usuario->getUsername(),
            "estado" => $estado->value,
        ]);

        return $fila;
    }

    /**
     * Las devoluciones sin respuesta del cobro que la pasarela ya muestra
     * entre sus relacionadas quedan aprobadas (`DevolucionIncierta`). Se
     * llama al abrir el detalle del cobro; sin inciertas, no escribe nada.
     */
    public function confirmarInciertas(PagoWeb|ModificacionCompra $cobro, TransaccionPasarela $transaccion): void
    {
        $inciertas = array_filter($this->de((string) $cobro->getReferenciaPasarela()), static fn(ReembolsoPago $f) => $f->getEstado() === EstadoReembolso::INCIERTO);
        if ($inciertas !== []) {
            $this->resolverInciertas($cobro, static fn(array $filas) => DevolucionIncierta::confirmar($filas, $transaccion));
        }
    }

    /**
     * Marca como «no salió» la devolución sin respuesta `$filaId` del cobro
     * `$transaccion`: queda rechazada y su monto se puede volver a devolver.
     * Antes se consulta la pasarela; si la muestra, queda aprobada.
     *
     * @throws VentaRechazada si no es una incierta de ese cobro, falta el motivo, es reciente o la pasarela no muestra el cobro
     */
    public function noSalio(Usuario $usuario, int $empresaId, string $transaccion, int $filaId, string $motivo): ReembolsoPago
    {
        $fila = $this->em->find(ReembolsoPago::class, $filaId);
        $cobro = $this->cobro($transaccion);
        if ($fila === null || $cobro === null || $fila->getTransaccion() !== $transaccion || $fila->getEmpresa()?->getId() !== $empresaId) {
            throw new VentaRechazada("Esa devolución no es de este cobro.", "devolucion_no_encontrada", 404);
        }
        $impedimento = DevolucionIncierta::impedimento($fila, $motivo, new \DateTimeImmutable());
        if ($impedimento !== null) {
            throw $impedimento;
        }
        $detalle = $this->transacciones->detalle($empresaId, $transaccion)
            ?? throw new VentaRechazada("Cybersource todavía no muestra el cobro: no se puede comprobar si la devolución salió. Intente en unos minutos.", "transaccion_no_disponible", 409);

        $this->resolverInciertas($cobro, static fn(array $filas) => DevolucionIncierta::marcarNoSalio($filas, $fila, $detalle, $usuario, $motivo, new \DateTimeImmutable()));

        return $fila;
    }

    /**
     * Lo que el sistema devolvió solo (cobro sin venta o modificación sin
     * aplicar), para que cuente en el tope. Lo guarda el flush de quien llama.
     */
    public function anotarAutomatico(PagoWeb|ModificacionCompra $cobro, ?Devolucion $devolucion, string $motivo, ?string $error = null): void
    {
        $transaccion = $cobro->getReferenciaPasarela();
        if ($transaccion === null) {
            return;
        }
        $empresa = $this->empresaDe($cobro);
        $fila = new ReembolsoPago(
            $empresa !== null ? $this->em->getReference(Empresa::class, $empresa) : null,
            $transaccion,
            $this->compraDe($cobro),
            $cobro instanceof ModificacionCompra ? $cobro : null,
            $devolucion?->tipo ?? TipoDevolucion::ANULACION,
            $cobro->getMonto(),
            $motivo,
            null,
        );
        $fila->cerrar(
            $devolucion?->aprobada === true ? EstadoReembolso::APROBADO : EstadoReembolso::RECHAZADO,
            $devolucion?->tipo ?? TipoDevolucion::ANULACION,
            $devolucion?->referencia,
            $error ?? $devolucion?->mensaje,
        );
        $this->em->persist($fila);
    }

    /** @return list<ReembolsoPago> los intentos de devolver ese cobro, el último primero */
    public function de(string $transaccion): array
    {
        return $this->em->getRepository(ReembolsoPago::class)->findBy(["transaccion" => $transaccion], ["creado" => "DESC", "id" => "DESC"]);
    }

    /**
     * Aplica `$resolver` a las filas del cobro con la compra bloqueada, como
     * el reembolso, y deja anotado cómo quedó cada incierta que resolvió.
     *
     * @param callable(list<ReembolsoPago>): mixed $resolver
     */
    private function resolverInciertas(PagoWeb|ModificacionCompra $cobro, callable $resolver): void
    {
        $transaccion = (string) $cobro->getReferenciaPasarela();
        $resueltas = $this->transaccion->ejecutar(function () use ($cobro, $transaccion, $resolver): array {
            $this->em->lock($this->compraDe($cobro) ?? $cobro, LockMode::PESSIMISTIC_WRITE);
            $filas = $this->de($transaccion);
            foreach ($filas as $f) {
                $this->em->refresh($f);
            }
            $inciertas = array_filter($filas, static fn(ReembolsoPago $f) => $f->getEstado() === EstadoReembolso::INCIERTO);
            $resolver($filas);
            $resueltas = array_values(array_filter($inciertas, static fn(ReembolsoPago $f) => $f->getEstado() !== EstadoReembolso::INCIERTO));
            foreach ($resueltas as $f) {
                if ($f->getEstado() === EstadoReembolso::APROBADO) {
                    $this->siQuedoDevuelto($cobro, $f);
                }
            }

            return $resueltas;
        });
        foreach ($resueltas as $f) {
            $this->logger->notice("Reembolso {fila} de {transaccion}, sin respuesta: {estado} ({por}).", [
                "fila" => $f->getId(),
                "transaccion" => $transaccion,
                "estado" => $f->getEstado()->value,
                "por" => $f->getResueltoPor()?->getUsername() ?? "la pasarela lo muestra",
            ]);
        }
    }

    /**
     * Un cobro sin venta queda reembolsado cuando no queda nada por devolver
     * y ninguna devolución espera respuesta o confirmación.
     */
    private function siQuedoDevuelto(PagoWeb|ModificacionCompra $cobro, ReembolsoPago $fila): void
    {
        if (!$cobro instanceof PagoWeb || $cobro->getEstado() !== EstadoPagoWeb::REEMBOLSO_PENDIENTE || !$this->tope($cobro)["monto"]->isZero()) {
            return;
        }
        foreach ($this->de((string) $cobro->getReferenciaPasarela()) as $f) {
            if (in_array($f->getEstado(), [EstadoReembolso::ENVIADO, EstadoReembolso::INCIERTO], true)) {
                return;
            }
        }
        $cobro->registrar(EstadoPagoWeb::REEMBOLSADO, mensaje: sprintf("Devuelto por %s: %s", $fila->getUsuario()?->getUsername() ?? "el sistema", $fila->getMotivo()));
    }

    /** @param list<string> $transacciones */
    private function devuelto(array $transacciones, Money $cero): Money
    {
        if ($transacciones === []) {
            return $cero;
        }
        $centavos = (int) $this->em->createQueryBuilder()
            ->select("COALESCE(SUM(r.monto.monto), 0)")
            ->from(ReembolsoPago::class, "r")
            ->where("r.transaccion IN (:transacciones) AND r.estado IN (:cuentan)")
            ->setParameter("transacciones", $transacciones)
            ->setParameter("cuentan", array_values(array_map(
                static fn(EstadoReembolso $e) => $e->value,
                array_filter(EstadoReembolso::cases(), static fn(EstadoReembolso $e) => $e->cuenta()),
            )))
            ->getQuery()
            ->getSingleScalarResult();

        return new Money($centavos, $cero->getCurrency());
    }
}
