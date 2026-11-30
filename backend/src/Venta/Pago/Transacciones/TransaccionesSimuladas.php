<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Entity\Enum\EstadoPagoWeb;
use App\Entity\Enum\EstadoReembolso;
use App\Entity\Enum\TipoDevolucion;
use App\Entity\ModificacionCompra;
use App\Entity\PagoWeb;
use App\Entity\ReembolsoPago;
use App\Venta\EnLinea\Modificacion\MisCompras;
use App\Venta\Pago\Devolucion;
use App\Venta\Pago\PasarelaSimulada;
use Doctrine\ORM\EntityManagerInterface;
use Money\Money;
use Symfony\Component\HttpClient\Exception\TransportException;
use Symfony\Component\Uid\Uuid;

/**
 * Transacciones de la pasarela simulada (desarrollo, sin red): los cobros
 * son los `PagoWeb` con referencia (la búsqueda) y las `ModificacionCompra`
 * (solo en el detalle); sus devoluciones, los `ReembolsoPago` aprobados.
 *
 * Montos de prueba al devolver, como las tarjetas de `PasarelaSimulada`:
 *
 * - Q 0.98 → no responde, pero la devolución sale: aparece entre las
 *   relacionadas del cobro (`SIM-SALIO-<fila>`);
 * - Q 0.99 → no responde y no sale.
 */
final class TransaccionesSimuladas implements Transacciones
{
    public const SIN_RESPUESTA_SALE = 98;
    public const SIN_RESPUESTA_NO_SALE = 99;

    public function __construct(
        private readonly EntityManagerInterface $em,
    ) {}

    public function buscar(BusquedaTransacciones $busqueda): array
    {
        $qb = $this->em->createQueryBuilder()
            ->from(PagoWeb::class, "p")
            ->where("IDENTITY(p.empresa) = :empresa AND p.referenciaPasarela IS NOT NULL")
            ->andWhere("p.creado >= :desde AND p.creado < :hasta")
            ->setParameter("empresa", $busqueda->empresa)
            ->setParameter("desde", $busqueda->desde)
            ->setParameter("hasta", $busqueda->fin());
        if ($busqueda->referencia !== null) {
            Uuid::isValid($busqueda->referencia)
                ? $qb->andWhere("p.token = :token")->setParameter("token", Uuid::fromString($busqueda->referencia), "uuid")
                : $qb->andWhere("p.referenciaPasarela = :ref")->setParameter("ref", $busqueda->referencia);
        }
        if ($busqueda->correo !== null) {
            $qb->andWhere("p.correo = :correo")->setParameter("correo", $busqueda->correo);
        }
        if ($busqueda->ultimos4 !== null) {
            $qb->andWhere("p.ultimos4 = :ultimos4")->setParameter("ultimos4", $busqueda->ultimos4);
        }
        if ($busqueda->centavos !== null) {
            $qb->andWhere("p.monto.monto = :centavos")->setParameter("centavos", $busqueda->centavos);
        }
        $total = (int) (clone $qb)->select("COUNT(p.id)")->getQuery()->getSingleScalarResult();
        /** @var list<PagoWeb> $pagos */
        $pagos = $qb->select("p")
            ->orderBy("p.creado", "DESC")
            ->setFirstResult(($busqueda->pagina - 1) * BusquedaTransacciones::POR_PAGINA)
            ->setMaxResults(BusquedaTransacciones::POR_PAGINA)
            ->getQuery()
            ->getResult();

        return ["items" => array_map($this->cobro(...), $pagos), "total" => $total];
    }

    public function detalle(int $empresaId, string $id): ?TransaccionPasarela
    {
        // Como en la pasarela, cada comercio ve solo lo suyo.
        $cobro = $this->em->getRepository(PagoWeb::class)->findOneBy(["referenciaPasarela" => $id])
            ?? $this->em->getRepository(ModificacionCompra::class)->findOneBy(["referenciaPasarela" => $id]);
        if ($cobro !== null) {
            $empresa = $cobro instanceof PagoWeb ? $cobro->getEmpresa()?->getId() : MisCompras::empresaQueCobra($cobro->getBoletoVenta());

            return $empresa === $empresaId ? $this->cobro($cobro)->conRelacionadas($this->devoluciones($cobro)) : null;
        }
        $reembolso = $this->em->getRepository(ReembolsoPago::class)->findOneBy(["referencia" => $id]);

        return $reembolso !== null && $reembolso->getEmpresa()?->getId() === $empresaId ? self::devolucion($reembolso) : null;
    }

    public function devolver(int $empresaId, string $id, Money $monto, bool $anularPrimero): Devolucion
    {
        if (in_array((int) $monto->getAmount(), [self::SIN_RESPUESTA_SALE, self::SIN_RESPUESTA_NO_SALE], true)) {
            throw new TransportException("Pasarela simulada: sin respuesta.");
        }

        return new Devolucion($anularPrimero ? TipoDevolucion::ANULACION : TipoDevolucion::REEMBOLSO, true, PasarelaSimulada::referencia());
    }

    private function cobro(PagoWeb|ModificacionCompra $c): TransaccionPasarela
    {
        $estado = $c->getEstado();
        $aplicaciones = match ($estado) {
            EstadoPagoWeb::AUTENTICACION => [self::aplicacion("ics_pa_enroll", "3-D Secure (verificación)", true)],
            EstadoPagoWeb::RECHAZADO => [self::aplicacion("ics_auth", "Autorización", false, $c->getMensaje())],
            default => [self::aplicacion("ics_auth", "Autorización", true), self::aplicacion("ics_bill", "Captura", true)],
        };
        $creado = $c instanceof PagoWeb ? $c->getCreado() : $c->getCreada();

        return new TransaccionPasarela(
            id: (string) $c->getReferenciaPasarela(),
            fecha: $creado,
            referencia: $c->getToken()->toRfc4122(),
            monto: $c->getMonto(),
            estado: EstadoTransaccion::de($aplicaciones),
            aplicaciones: $aplicaciones,
            marca: $c->getMarca(),
            ultimos4: $c->getUltimos4(),
            autorizacion: $c->getAutorizacion(),
            eci: $c->getMarca() === "mastercard" ? "02" : "05",
            riesgo: "ACCEPT",
        );
    }

    /** @return list<TransaccionPasarela> */
    private function devoluciones(PagoWeb|ModificacionCompra $c): array
    {
        $filas = $this->em->getRepository(ReembolsoPago::class)->findBy(
            ["transaccion" => $c->getReferenciaPasarela(), "estado" => [EstadoReembolso::APROBADO, EstadoReembolso::INCIERTO]],
            ["creado" => "ASC"],
        );
        $devoluciones = [];
        foreach ($filas as $r) {
            if ($r->getEstado() === EstadoReembolso::APROBADO) {
                $devoluciones[] = self::devolucion($r);
            } elseif ((int) $r->getMonto()->getAmount() === self::SIN_RESPUESTA_SALE) {
                $devoluciones[] = self::devolucion($r, "SIM-SALIO-" . $r->getId());
            }
        }
        if ($devoluciones === [] && $c->getEstado() === EstadoPagoWeb::REEMBOLSADO) {
            // Devuelto solo antes de que existieran las filas: la anulación del sistema.
            $devoluciones[] = new TransaccionPasarela("SIM-ANULADA", $c instanceof PagoWeb ? $c->getActualizado() : $c->getActualizada(), $c->getReferenciaPasarela(), $c->getMonto(), EstadoTransaccion::ANULACION, [self::aplicacion("ics_void", "Anulación", true)]);
        }

        return $devoluciones;
    }

    /** `$salio`: el id de la devolución que la pasarela hizo sin responder (la fila sigue incierta). */
    private static function devolucion(ReembolsoPago $r, ?string $salio = null): TransaccionPasarela
    {
        $anulacion = $r->getTipo() === TipoDevolucion::ANULACION;
        $aplicacion = $salio !== null
            ? self::aplicacion($anulacion ? "ics_void" : "ics_credit", $anulacion ? "Anulación" : "Reembolso", true)
            : self::aplicacion($anulacion ? "ics_void" : "ics_credit", $anulacion ? "Anulación" : "Reembolso", $r->getEstado() === EstadoReembolso::APROBADO, $r->getMensaje());

        return new TransaccionPasarela(
            id: $salio ?? (string) $r->getReferencia(),
            fecha: $salio !== null ? $r->getCreado()->modify("+2 seconds") : $r->getCreado(),
            referencia: $r->getTransaccion(),
            monto: $r->getMonto(),
            estado: EstadoTransaccion::de([$aplicacion]),
            aplicaciones: [$aplicacion],
        );
    }

    /** @return array{codigo: string, nombre: string, exito: bool, motivo: ?string} */
    private static function aplicacion(string $codigo, string $nombre, bool $exito, ?string $motivo = null): array
    {
        return ["codigo" => $codigo, "nombre" => $nombre, "exito" => $exito, "motivo" => $motivo];
    }
}
