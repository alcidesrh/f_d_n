<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Entity\BoletoAsiento;
use App\Entity\BoletoVenta;
use App\Entity\Base\PersonaBase;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoReembolso;
use App\Entity\ModificacionCompra;
use App\Entity\PagoWeb;
use App\Entity\ReembolsoPago;
use App\Entity\Usuario;
use App\Venta\Boleto\DatosBoleto;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Lo que muestra «Transacciones con tarjeta» (ADR-075): lo que dice la
 * pasarela, unido a la compra del sistema que la hizo (por el id de la
 * transacción, `referenciaPasarela`), sus devoluciones y cuánto queda por
 * devolver. La compra solo se muestra si es del comercio consultado.
 */
final class ConsultaTransacciones
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Transacciones $transacciones,
        private readonly TransaccionesActivas $activas,
        private readonly Reembolsos $reembolsos,
    ) {}

    /** @return array{items: list<array<string, mixed>>, total: int, pagina: int, porPagina: int, simulada: bool} */
    public function buscar(BusquedaTransacciones $busqueda): array
    {
        $resultado = $this->transacciones->buscar($busqueda);
        $compras = $this->comprasDe(array_map(static fn(TransaccionPasarela $t) => $t->id, $resultado["items"]), $busqueda->empresa);

        return [
            "items" => array_map(static fn(TransaccionPasarela $t) => [...$t->toArray(), "compra" => $compras[$t->id] ?? null], $resultado["items"]),
            "total" => $resultado["total"],
            "pagina" => $busqueda->pagina,
            "porPagina" => BusquedaTransacciones::POR_PAGINA,
            "simulada" => $this->activas->sonSimuladas(),
        ];
    }

    /**
     * `devolucion`: si la transacción es una anulación o un reembolso que se
     * pidió desde aquí, esa fila con el cobro original.
     *
     * @return array<string, mixed>
     */
    public function detalle(int $empresaId, string $id, bool $puedeReembolsar): array
    {
        $transaccion = $this->transacciones->detalle($empresaId, $id);
        $cobro = $this->reembolsos->cobro($id);
        if ($cobro !== null && $this->reembolsos->empresaDe($cobro) !== $empresaId) {
            $cobro = null;
        }
        // Lo que la pasarela ya muestra deja de estar sin respuesta, lo abra quien lo abra.
        if ($cobro !== null && $transaccion !== null) {
            $this->reembolsos->confirmarInciertas($cobro, $transaccion);
        }
        $tope = $cobro !== null && $puedeReembolsar ? $this->reembolsos->tope($cobro) : null;
        // Si no es un cobro, puede ser una devolución que se pidió desde aquí.
        $devolucion = $cobro === null ? $this->em->getRepository(ReembolsoPago::class)->findOneBy(["referencia" => $id]) : null;
        if ($devolucion !== null && $devolucion->getEmpresa()?->getId() !== $empresaId) {
            $devolucion = null;
        }

        return [
            "id" => $id,
            "empresa" => $empresaId,
            "disponible" => $transaccion !== null,
            "transaccion" => $transaccion?->toArray(),
            "compra" => $cobro !== null ? $this->compra($cobro) : null,
            "devolucion" => $devolucion !== null ? [...self::fila($devolucion), "transaccion" => $devolucion->getTransaccion(), "compra" => $devolucion->getPagoWeb()?->getId()] : null,
            "reembolsos" => $cobro !== null ? array_map(self::fila(...), $this->reembolsos->de($id)) : [],
            "tope" => $tope !== null ? ["monto" => DatosBoleto::importe($tope["monto"]), "motivo" => $tope["motivo"]] : null,
            "simulada" => $this->activas->sonSimuladas(),
        ];
    }

    /**
     * `resuelto`: cómo se resolvió si quedó sin respuesta (`usuario` null: la
     * pasarela la mostró). `noSalioDesde`: si sigue sin respuesta, desde
     * cuándo se puede marcar como «no salió».
     *
     * @return array<string, mixed>
     */
    public static function fila(ReembolsoPago $r): array
    {
        return [
            "id" => $r->getId(),
            "tipo" => $r->getTipo()->value,
            "estado" => $r->getEstado()->value,
            "monto" => DatosBoleto::importe($r->getMonto()),
            "motivo" => $r->getMotivo(),
            "referencia" => $r->getReferencia(),
            "mensaje" => $r->getMensaje(),
            "usuario" => self::usuario($r->getUsuario()),
            "creado" => $r->getCreado()->format(\DATE_ATOM),
            "resuelto" => $r->getResuelto() !== null
                ? ["fecha" => $r->getResuelto()->format(\DATE_ATOM), "usuario" => self::usuario($r->getResueltoPor()), "nota" => $r->getResolucion()]
                : null,
            "noSalioDesde" => $r->getEstado() === EstadoReembolso::INCIERTO ? DevolucionIncierta::marcableDesde($r)->format(\DATE_ATOM) : null,
        ];
    }

    /** @return array{id: ?int, nombre: string}|null */
    private static function usuario(?Usuario $u): ?array
    {
        return $u !== null ? ["id" => $u->getId(), "nombre" => PersonaBase::nombreCompletoDe($u->getNombre(), $u->getApellido()) ?: $u->getUsername()] : null;
    }

    /**
     * La compra resumida de cada transacción que es un cobro del sistema.
     *
     * @param list<string> $ids
     *
     * @return array<string, array<string, mixed>>
     */
    private function comprasDe(array $ids, int $empresaId): array
    {
        $ids = array_values(array_filter($ids));
        if ($ids === []) {
            return [];
        }
        $cobros = [
            ...$this->em->getRepository(PagoWeb::class)->findBy(["referenciaPasarela" => $ids]),
            ...$this->em->getRepository(ModificacionCompra::class)->findBy(["referenciaPasarela" => $ids]),
        ];
        $compras = [];
        foreach ($cobros as $c) {
            if ($this->reembolsos->empresaDe($c) === $empresaId) {
                $compras[(string) $c->getReferenciaPasarela()] = $this->resumen($c, $this->reembolsos->compraDe($c));
            }
        }

        return $compras;
    }

    /** @return array<string, mixed> */
    private function compra(PagoWeb|ModificacionCompra $cobro): array
    {
        $compra = $this->reembolsos->compraDe($cobro);
        $ventas = array_values(array_filter([$compra?->getBoletoVenta(), $compra?->getBoletoVentaRegreso()]));

        return [
            ...$this->resumen($cobro, $compra),
            "correo" => $compra?->getCorreo(),
            "mensaje" => $cobro->getMensaje(),
            "ventas" => array_map(static function (BoletoVenta $v): array {
                $anulados = array_values(array_filter($v->getAsientos()->toArray(), static fn(BoletoAsiento $b) => $b->getEstado() === EstadoBoletoAsiento::ANULADO));

                return [
                    "id" => $v->getId(),
                    "codigo" => sprintf("%08d", (int) $v->getId()),
                    "boletos" => count(array_filter($v->getAsientos()->toArray(), static fn(BoletoAsiento $b) => $b->getEstado() !== EstadoBoletoAsiento::REASIGNADO)),
                    "anulados" => count($anulados),
                    "total" => DatosBoleto::importe($v->getTotal()),
                ];
            }, $ventas),
        ];
    }

    /** @return array<string, mixed> */
    private function resumen(PagoWeb|ModificacionCompra $cobro, ?PagoWeb $compra): array
    {
        $comprador = $compra?->getComprador() ?? [];

        return [
            "tipo" => $cobro instanceof PagoWeb ? "compra" : "modificacion",
            "id" => $compra?->getId(),
            "modificacion" => $cobro instanceof ModificacionCompra ? $cobro->getId() : null,
            "estado" => $cobro->getEstado()->value,
            "comprador" => trim(($comprador["nombre"] ?? "") . " " . ($comprador["apellido"] ?? "")) ?: null,
            "monto" => DatosBoleto::importe($cobro->getMonto()),
        ];
    }
}
