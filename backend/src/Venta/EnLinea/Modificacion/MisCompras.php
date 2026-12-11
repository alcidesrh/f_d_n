<?php

declare(strict_types=1);

namespace App\Venta\EnLinea\Modificacion;

use App\Entity\BoletoAsiento;
use App\Entity\BoletoVenta;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoPagoWeb;
use App\Entity\Enum\TransicionBoleto;
use App\Entity\PagoWeb;
use App\Entity\Salida;
use App\Ruta\ParadasDeRutas;
use App\Venta\Boleto\DatosBoleto;
use App\Venta\Boleto\Flujo\FlujoBoleto;
use App\Venta\EnLinea\AjustesPagina;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\HorasSalida;
use App\Venta\Itinerarios;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;

/**
 * «Mis compras» en la página: los viajes comprados en línea con un correo
 * (uno por venta: la ida y, si hubo, el regreso), los próximos primero (el
 * que sale antes, arriba) y luego los pasados (el más reciente, arriba).
 * Un viaje próximo dice si el cliente puede modificarlo o posponerlo y hasta
 * cuándo; uno pasado, si tiene factura para descargar. Los asientos
 * pospuestos van aparte, en `pendientes` (arriba de todo): se agendan.
 */
final class MisCompras
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly HorasSalida $horas,
        private readonly AjustesPagina $ajustes,
        private readonly FlujoBoleto $flujo,
        private readonly AgendaCompras $agenda,
        private readonly ClockInterface $reloj,
        private readonly Itinerarios $itinerarios,
        private readonly ParadasDeRutas $paradas,
    ) {}

    /** Si hay alguna compra completada con ese correo (para enviarle el enlace de acceso). */
    public function tieneCompras(string $correo): bool
    {
        return $this->em->getRepository(PagoWeb::class)->count(["correo" => LlaveCliente::normalizar($correo), "estado" => EstadoPagoWeb::COMPLETADO]) > 0;
    }

    /**
     * @return array{correo: string, pendientes: list<array<string, mixed>>, futuros: list<array<string, mixed>>, pasados: list<array<string, mixed>>, politica: array<string, mixed>}
     */
    public function de(string $correo): array
    {
        $ahora = $this->reloj->now();
        $politica = $this->ajustes->politicaModificacion();
        $pendientes = [];
        $futuros = [];
        $pasados = [];
        $pagos = $this->pagos($correo);
        $this->precargar($pagos);
        foreach ($pagos as $pago) {
            $ventas = array_values(array_filter([$pago->getBoletoVenta(), $pago->getBoletoVentaRegreso()]));
            foreach ($ventas as $i => $venta) {
                $sentido = count($ventas) > 1 ? ($i === 0 ? "ida" : "regreso") : null;
                $vivos = self::vivos($venta);
                $pospuestos = array_values(array_filter($vivos, static fn(BoletoAsiento $b) => $b->getEstado() === EstadoBoletoAsiento::POSPUESTO));
                if ($pospuestos !== []) {
                    $pendientes[] = $this->viaje($pago, $venta, $sentido, $pospuestos, $politica, $ahora, pendiente: true);
                }
                $activos = array_values(array_filter($vivos, static fn(BoletoAsiento $b) => $b->getEstado() !== EstadoBoletoAsiento::POSPUESTO));
                // Sin vivos el viaje está anulado y se muestran todos; con solo pospuestos, va solo en pendientes.
                $viaje = $vivos === [] || $activos !== [] ? $this->viaje($pago, $venta, $sentido, $activos, $politica, $ahora) : null;
                if ($viaje === null) {
                    continue;
                }
                if ($viaje["futuro"]) {
                    $futuros[] = $viaje;
                } else {
                    $pasados[] = $viaje;
                }
            }
        }
        // Próximos: el que sale antes primero. Pasados: el más reciente primero.
        usort($futuros, static fn(array $a, array $b) => [$a["fecha"], $a["id"]] <=> [$b["fecha"], $b["id"]]);
        usort($pasados, static fn(array $a, array $b) => [$b["fecha"], $b["id"]] <=> [$a["fecha"], $a["id"]]);
        // Pendientes: el que se compró antes primero.
        usort($pendientes, static fn(array $a, array $b) => [$a["comprada"], $a["id"]] <=> [$b["comprada"], $b["id"]]);

        return [
            "correo" => LlaveCliente::normalizar($correo),
            "pendientes" => $pendientes,
            "futuros" => $futuros,
            "pasados" => $pasados,
            "politica" => [
                "modificacionesPorAsiento" => $politica->modificacionesPorAsiento,
                "minutosAntes" => $politica->minutosAntes,
                "penalizacion" => DatosBoleto::importe($politica->penalizacion->unitaria()),
                "penalizacionPorAsiento" => $politica->penalizacion->porAsiento,
                "posponerMinutos" => $politica->posponerMinutos,
            ],
        ];
    }

    /**
     * La venta, si es de una compra en línea de ese correo.
     *
     * @return array{venta: BoletoVenta, pago: PagoWeb}
     *
     * @throws VentaRechazada 404 si no existe o es de otro
     */
    public function venta(string $correo, int $ventaId): array
    {
        /** @var PagoWeb|null $pago */
        $pago = $this->em->createQueryBuilder()
            ->select("p")
            ->from(PagoWeb::class, "p")
            ->where("p.correo = :correo AND p.estado = :estado")
            ->andWhere("IDENTITY(p.boletoVenta) = :venta OR IDENTITY(p.boletoVentaRegreso) = :venta")
            ->setParameter("correo", LlaveCliente::normalizar($correo))
            ->setParameter("estado", EstadoPagoWeb::COMPLETADO)
            ->setParameter("venta", $ventaId)
            ->setMaxResults(1)
            ->getQuery()
            ->getOneOrNullResult();
        $venta = $pago?->getBoletoVenta()?->getId() === $ventaId ? $pago->getBoletoVenta() : $pago?->getBoletoVentaRegreso();
        if ($pago === null || $venta === null) {
            throw new VentaRechazada("No encontramos ese viaje entre sus compras.", "viaje_no_encontrado", 404);
        }

        return ["venta" => $venta, "pago" => $pago];
    }

    /**
     * Boletos vivos de la venta (ni anulados ni reasignados).
     *
     * @return list<BoletoAsiento>
     */
    public static function vivos(BoletoVenta $venta): array
    {
        $vivos = array_values(array_filter(
            $venta->getAsientos()->toArray(),
            static fn(BoletoAsiento $b) => !in_array($b->getEstado(), [EstadoBoletoAsiento::ANULADO, EstadoBoletoAsiento::REASIGNADO], true),
        ));
        usort($vivos, static fn(BoletoAsiento $a, BoletoAsiento $b) => [$a->getSalida()->getFecha(), $a->getAsiento()->getNumero()] <=> [$b->getSalida()->getFecha(), $b->getAsiento()->getNumero()]);

        return $vivos;
    }

    /** Empresa cuyo comercio cobra una modificación de la venta: la del viaje. */
    public static function empresaQueCobra(BoletoVenta $venta): ?int
    {
        $b = self::vivos($venta)[0] ?? $venta->getAsientos()->first() ?: null;

        return $b?->getSalida()?->getEmpresa()?->getId();
    }

    /** @return list<PagoWeb> con sus ventas (ida y regreso) */
    private function pagos(string $correo): array
    {
        /** @var list<PagoWeb> $pagos */
        $pagos = $this->em->createQueryBuilder()
            ->select("p", "v", "vr")
            ->from(PagoWeb::class, "p")
            ->leftJoin("p.boletoVenta", "v")
            ->leftJoin("p.boletoVentaRegreso", "vr")
            ->where("p.correo = :correo AND p.estado = :estado")
            ->setParameter("correo", LlaveCliente::normalizar($correo))
            ->setParameter("estado", EstadoPagoWeb::COMPLETADO)
            ->orderBy("p.id", "DESC")
            ->setMaxResults(200)
            ->getQuery()
            ->getResult();

        return $pagos;
    }

    /**
     * Lo que recorre `viaje()` para todas las compras, en pocas consultas: los
     * boletos de cada venta con su asiento, su salida (y empresa) y su
     * trayecto (con sus enclaves), la factura, las paradas de las rutas y el
     * horario de las salidas (`HorasSalida`). Sin esto, cada venta, boleto,
     * asiento, salida, trayecto y enclave era una consulta.
     *
     * @param list<PagoWeb> $pagos
     */
    private function precargar(array $pagos): void
    {
        $ventas = [];
        foreach ($pagos as $pago) {
            foreach ([$pago->getBoletoVenta(), $pago->getBoletoVentaRegreso()] as $venta) {
                if ($venta !== null) {
                    $ventas[(int) $venta->getId()] = true;
                }
            }
        }
        if ($ventas === []) {
            return;
        }
        $this->em->createQueryBuilder()
            ->select("v", "f", "b", "a", "s", "em", "t", "o", "d")
            ->from(BoletoVenta::class, "v")
            ->leftJoin("v.factura", "f")
            ->leftJoin("v.asientos", "b")
            ->leftJoin("b.asiento", "a")
            ->leftJoin("b.salida", "s")
            ->leftJoin("s.empresa", "em")
            ->leftJoin("b.trayecto", "t")
            ->leftJoin("t.origen", "o")
            ->leftJoin("t.destino", "d")
            ->where("v.id IN (:ventas)")
            ->orderBy("b.id", "ASC")
            ->setParameter("ventas", array_keys($ventas))
            ->getQuery()
            ->getResult();

        $salidas = [];
        foreach ($pagos as $pago) {
            foreach ([$pago->getBoletoVenta(), $pago->getBoletoVentaRegreso()] as $venta) {
                foreach ($venta?->getAsientos() ?? [] as $b) {
                    if ($b->getSalida() !== null) {
                        $salidas[(int) $b->getSalida()->getId()] = $b->getSalida();
                    }
                }
            }
        }
        $this->paradas->cargar(array_values(array_unique(array_filter(array_map(static fn(Salida $s) => $s->getRuta()?->getId(), $salidas)))));
        $this->itinerarios->deSalidas(array_values($salidas));
    }

    /**
     * El viaje con los boletos dados: los activos de la venta (sin vivos, todos:
     * está anulado) o, `$pendiente`, sus pospuestos.
     *
     * @param list<BoletoAsiento> $boletos
     *
     * @return array<string, mixed>|null
     */
    private function viaje(PagoWeb $pago, BoletoVenta $venta, ?string $sentido, array $boletos, PoliticaModificacion $politica, \DateTimeImmutable $ahora, bool $pendiente = false): ?array
    {
        $anulado = !$pendiente && $boletos === [];
        $boletos = $anulado ? $venta->getAsientos()->toArray() : $boletos;
        if ($boletos === []) {
            return null;
        }
        $filas = [];
        $fecha = null;
        $motivoCerrada = null;
        $limitePosponer = null;
        foreach ($boletos as $b) {
            $subida = $this->horas->subida($b->getSalida(), (int) $b->getTrayecto()->getOrigen()->getId());
            $fecha = $fecha === null ? $subida["hora"] : min($fecha, $subida["hora"]);
            $motivo = $anulado ? "El viaje está anulado." : ($pendiente ? null : $politica->motivoCerrada($subida["hora"], $ahora));
            $motivo ??= $this->flujo->rechazo($b, TransicionBoleto::REASIGNAR)?->getMessage();
            $motivoCerrada ??= $motivo;
            $posponible = !$pendiente && !$anulado && $b->getEstado() === EstadoBoletoAsiento::EMITIDO
                && $this->agenda->motivoNoPosponible($b, $politica, $ahora) === null;
            if ($posponible) {
                $limitePosponer = $limitePosponer === null ? $politica->limitePosponer($subida["hora"]) : min($limitePosponer, $politica->limitePosponer($subida["hora"]));
            }
            $filas[] = [
                "id" => $b->getId(),
                "asiento" => $b->getAsiento()->getNumero(),
                "asientoId" => $b->getAsiento()->getId(),
                "clase" => $b->getAsiento()->getClase()->value,
                "precio" => DatosBoleto::importe($b->getPrecio()),
                "estado" => $b->getEstado()->value,
                "salida" => [
                    "id" => $b->getSalida()->getId(),
                    "salidaOrigen" => $subida["hora"]->format(DATE_ATOM),
                    "salidaPrecision" => $subida["precision"]->value,
                    "rutaOrigen" => $b->getSalida()->getRuta()?->getOrigen()?->getNombre(),
                    "llegada" => $this->horas->enParada($b->getSalida(), (int) $b->getTrayecto()->getDestino()->getId())?->format(DATE_ATOM),
                ],
                "trayecto" => [
                    "id" => $b->getTrayecto()->getId(),
                    "origen" => ["id" => $b->getTrayecto()->getOrigen()->getId(), "nombre" => $b->getTrayecto()->getOrigen()->getNombre()],
                    "destino" => ["id" => $b->getTrayecto()->getDestino()->getId(), "nombre" => $b->getTrayecto()->getDestino()->getNombre()],
                ],
                "modificaciones" => $b->getModificaciones(),
                "modificable" => !$pendiente && $motivo === null && $politica->restantes($b->getModificaciones()) > 0,
                "posponible" => $posponible,
                "agendable" => $pendiente && $motivo === null,
                "motivo" => $motivo ?? ($politica->restantes($b->getModificaciones()) === 0 ? "Ya cambió este asiento las veces permitidas." : null),
            ];
        }
        $primero = $boletos[0];
        $futuro = !$pendiente && !$anulado && $fecha > $ahora;
        $factura = $venta->getFactura();
        $editable = $futuro && $motivoCerrada === null;
        $posponibles = array_filter($filas, static fn(array $f) => $f["posponible"]);

        return [
            "id" => $venta->getId(),
            "compra" => $pago->getId(),
            "sentido" => $sentido,
            "comprada" => $pago->getCreado()->format(DATE_ATOM),
            "fecha" => $fecha->format(DATE_ATOM),
            "futuro" => $futuro,
            "anulado" => $anulado,
            // Asientos pospuestos, por agendar (el viaje original ya no importa).
            "pendiente" => $pendiente,
            "empresa" => $primero->getSalida()->getEmpresa()?->getNombreCorto(),
            "origen" => $primero->getTrayecto()->getOrigen()->getNombre(),
            "destino" => $primero->getTrayecto()->getDestino()->getNombre(),
            "codigoBarras" => sprintf("%08d", $venta->getId()),
            "boletos" => $filas,
            "total" => DatosBoleto::importe($venta->getTotal()),
            "cargoModificacion" => $venta->getCargoModificacion()->isPositive() ? DatosBoleto::importe($venta->getCargoModificacion()) : null,
            "estadoFacturacion" => $venta->getEstadoFacturacion()->value,
            "factura" => $factura === null ? null : [
                "serie" => $factura->getSerie(),
                "numero" => $factura->numeroDte(),
                "uuid" => strtoupper((string) $factura->getUuid()?->toRfc4122()),
                "anulada" => $factura->isAnulada(),
                "urlPdf" => $factura->getUrlPdf(),
            ],
            // Pasados: la factura se descarga. Próximos: se modifican (si la política lo permite).
            "descargarFactura" => !$futuro && !$pendiente && $factura !== null && !$factura->isAnulada(),
            "editable" => $editable,
            "limiteModificacion" => $futuro ? $politica->limite($fecha)->format(DATE_ATOM) : null,
            "motivo" => $futuro || $pendiente ? $motivoCerrada : null,
            "posponible" => $posponibles !== [],
            "limitePosponer" => $limitePosponer?->format(DATE_ATOM),
            "agendable" => $pendiente && array_filter($filas, static fn(array $f) => $f["agendable"]) !== [],
        ];
    }
}
