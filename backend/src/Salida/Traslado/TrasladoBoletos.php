<?php

declare(strict_types=1);

namespace App\Salida\Traslado;

use App\Acceso\Alcance;
use App\Acceso\Capacidad;
use App\Acceso\FiltroAlcance;
use App\Bitacora\RegistradorBitacora;
use App\Croquis\CroquisBus;
use App\Entity\Asiento;
use App\Entity\BoletoAsiento;
use App\Entity\BoletoVenta;
use App\Entity\Bus;
use App\Entity\Cliente;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoFacturacion;
use App\Entity\ReservaAsiento;
use App\Entity\Salida;
use App\Salida\AgendaFlota;
use App\Salida\AsientosVendidos;
use App\Salida\Esquemas;
use App\Salida\SalidaRechazada;
use App\Salida\VistaSalida;
use App\Sincronizacion\Interruptor;
use App\Venta\Facturacion\CertificacionFallida;
use App\Venta\Facturacion\Facturador;
use App\Venta\Itinerario;
use App\Venta\Itinerarios;
use App\Venta\PublicadorOcupacion;
use App\Venta\Transaccion;
use Doctrine\DBAL\Exception\DriverException;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Traslado de boletos (ADR-079), en dos formas:
 *
 * - **Cambio de bus**: la salida toma otro bus (cualquier distribución) y sus
 *   boletos pasan a los asientos que se eligieron en el bus nuevo; en el
 *   anterior no puede quedar ninguno.
 * - **Pasar pasajeros a otra salida**, de la misma empresa o de otra:
 *   boletos de una salida pasan a asientos de la otra, en los dos sentidos.
 *   Entre empresas pasan todos los boletos de la venta juntos (la factura es
 *   de una sola empresa). Se comprueba todo sin guardar; luego su factura
 *   se anula en el certificador (si falla, no cambia nada) y, ya guardado, se
 *   certifica otra emitida por la empresa nueva. Si esa no sale, la venta
 *   queda por certificar y la reintenta `app:venta:certificar-pendientes`;
 *   si el traslado no se guarda, también (de nuevo por la empresa de antes).
 *
 * El boleto es el mismo (su código QR sigue valiendo): cambian su asiento, su
 * salida y su tramo en la ruta de la salida nueva. No se cobra ni se
 * devuelve nada: el precio vendido no se toca. Cada boleto que cambia anota
 * en su bitácora `trasladado` con el identificador del traslado, que es lo que
 * lee el informe (`InformeTraslado`).
 *
 * La propuesta por posición, el arrastre y revertir son de la pantalla; aquí
 * se valida y se guarda el resultado final en una transacción con las
 * salidas bloqueadas. La restricción de asientos se difiere al commit (dos
 * boletos pueden intercambiar asiento) y antes se comprueba la ocupación
 * final con `ReglasTraslado::choques`.
 */
final class TrasladoBoletos
{
    public const MODO_BUS = "bus";
    public const MODO_SALIDA = "salida";

    public const MOTIVO_ANULACION = "Traslado de los boletos a una salida de otra empresa";

    /** Sin fecha elegida, hasta cuánto antes y después de la salida se ofrecen otras para pasar pasajeros. */
    private const VENTANA_ANTES = "-1 day";
    private const VENTANA_DESPUES = "+2 days";
    private const MAX_CANDIDATAS = 60;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Transaccion $transaccion,
        private readonly Itinerarios $itinerarios,
        private readonly CroquisBus $croquis,
        private readonly AgendaFlota $agendas,
        private readonly Esquemas $esquemas,
        private readonly AsientosVendidos $vendidos,
        private readonly RegistradorBitacora $bitacora,
        private readonly PublicadorOcupacion $ocupacion,
        private readonly ClockInterface $reloj,
        private readonly Interruptor $sincronizacion,
        private readonly Facturador $facturador,
        private readonly LoggerInterface $logger,
    ) {}

    /**
     * Lo que pinta la pantalla: los dos croquis con sus boletos vivos (y las
     * reservas web, que no se mueven) y, por boleto, su tramo en cada salida.
     *
     * @return array<string, mixed>
     */
    public function vista(Salida $origen, ?int $busId, ?Salida $destino): array
    {
        ReglasTraslado::exigirTrasladable($origen);
        if ($busId !== null) {
            $bus = $this->busNuevo($origen, $busId);
            $boletos = $this->boletos([$origen]);
            $this->exigirEmpresaDelBus($origen, $bus, count($boletos));
            $salidas = [$origen];
            $ladoDestino = ["salida" => null, "salidaId" => (int) $origen->getId(), "bus" => VistaSalida::bus($bus), "croquis" => $this->croquis->leer($bus)["elementos"], "boletos" => [], "reservas" => []];
        } else {
            $this->exigirDestino($origen, $destino);
            $salidas = [$origen, $destino];
            $boletos = $this->boletos($salidas);
        }
        $itinerarios = $this->itinerarios->deSalidas($salidas);
        $reservas = $this->reservas($salidas);
        $vistas = array_map(fn(BoletoAsiento $b) => $this->vistaBoleto($b, $itinerarios), $boletos);
        $lado = fn(Salida $s) => [
            "salida" => VistaSalida::referencia($s) + ["estado" => $s->getEstado()->value],
            "salidaId" => (int) $s->getId(),
            "empresa" => self::empresa($s),
            "bus" => VistaSalida::bus($s->getBus()),
            "croquis" => $this->croquis->leer($s->getBus())["elementos"],
            "boletos" => array_values(array_filter($vistas, static fn(array $v) => $v["salida"] === $s->getId())),
            "reservas" => $reservas[(int) $s->getId()] ?? [],
        ];

        return [
            "modo" => $busId !== null ? self::MODO_BUS : self::MODO_SALIDA,
            "origen" => $lado($origen),
            "destino" => $busId !== null ? $ladoDestino : $lado($destino),
            "choque" => $busId !== null ? $this->choque($origen, $bus) : null,
            // ADR-042: un boleto que también está en el legado no cambia de número ni de salida mientras se sincroniza.
            "sincronizacion" => $this->sincronizacion->activo(),
        ];
    }

    /**
     * Salidas a las que se pueden pasar pasajeros: antes de salir, con bus,
     * de las empresas donde el usuario puede editar salidas (`$alcance`).
     * Filtros: `empresa` (sin ella, todas las del alcance), `ruta` y `fecha`
     * (ese día; sin ella, entre un día antes y dos después de la origen). Las
     * más cercanas a la hora de la origen, hasta `MAX_CANDIDATAS`.
     * `compatibles`: cuántos boletos de la origen viajan también en ella (su
     * trayecto es un par de sus paradas).
     *
     * @return list<array<string, mixed>>
     */
    public function candidatas(Salida $origen, Alcance $alcance, ?int $empresaId = null, ?int $rutaId = null, ?\DateTimeImmutable $dia = null): array
    {
        ReglasTraslado::exigirTrasladable($origen);
        $fecha = \DateTimeImmutable::createFromMutable($origen->getFecha());
        $qb = $this->em->createQueryBuilder()
            ->select("s", "r", "b", "e")
            ->from(Salida::class, "s")
            ->join("s.ruta", "r")
            ->join("s.bus", "b")
            ->leftJoin("s.empresa", "e")
            ->where("s.estado IN (:estados)")
            ->andWhere("s.id != :origen")
            ->andWhere("s.fecha >= :desde AND s.fecha < :hasta")
            ->setParameter("estados", array_map(static fn($e) => $e->value, ReglasTraslado::ESTADOS))
            ->setParameter("origen", $origen->getId())
            ->setParameter("desde", $dia ?? $fecha->modify(self::VENTANA_ANTES))
            ->setParameter("hasta", $dia?->modify("+1 day") ?? $fecha->modify(self::VENTANA_DESPUES));
        if ($empresaId !== null) {
            $qb->andWhere("s.empresa = :empresa")->setParameter("empresa", $empresaId);
        }
        if ($rutaId !== null) {
            $qb->andWhere("s.ruta = :ruta")->setParameter("ruta", $rutaId);
        }
        /** @var list<Salida> $salidas */
        $salidas = FiltroAlcance::aplicar($qb, $alcance, "s.empresa", compartidos: true)->getQuery()->getResult();
        usort($salidas, static fn(Salida $a, Salida $b) => abs($a->getFecha()->getTimestamp() - $fecha->getTimestamp()) <=> abs($b->getFecha()->getTimestamp() - $fecha->getTimestamp()));
        $salidas = array_slice($salidas, 0, self::MAX_CANDIDATAS);

        $trayectos = array_map(static fn(BoletoAsiento $b) => (int) $b->getTrayecto()->getId(), $this->boletos([$origen]));
        $itinerarios = $this->itinerarios->deSalidas($salidas);
        $ids = array_map(static fn(Salida $s) => (int) $s->getId(), $salidas);
        $vendidos = $ids === [] ? [] : $this->vendidos->porSalida($ids);
        $capacidad = $this->capacidades($ids);

        $empresa = $origen->getEmpresa()?->getId();
        $lista = array_map(static fn(Salida $s) => VistaSalida::referencia($s) + [
            "estado" => $s->getEstado()->value,
            "empresa" => self::empresa($s),
            "otraEmpresa" => $s->getEmpresa()?->getId() !== $empresa,
            "compatibles" => count(array_filter($trayectos, static fn(int $t) => $itinerarios[$s->getId()]->contieneTrayecto($t))),
            "vendidos" => $vendidos[$s->getId()] ?? 0,
            "capacidad" => $capacidad[$s->getId()] ?? 0,
        ], $salidas);
        usort($lista, static fn(array $a, array $b) => strcmp((string) $a["fecha"], (string) $b["fecha"]));

        return $lista;
    }

    /**
     * Guarda el traslado. Entre empresas, antes anula las facturas de las
     * ventas que cambian de empresa y después certifica las nuevas.
     *
     * @return array{traslado: string, movidos: int, salidas: list<int>, facturas: list<array{venta: int, factura: ?array{serie: ?string, numero: ?int}, error: ?string}>}
     *
     * @throws SalidaRechazada
     */
    public function guardar(int $origenId, SolicitudTraslado $solicitud): array
    {
        // Entre empresas, primero se comprueba todo sin guardar: las facturas solo se anulan si el traslado puede salir.
        $ventas = $this->entreEmpresas($origenId, $solicitud)
            ? $this->transaccion->ejecutar(fn() => $this->aplicar($origenId, $solicitud, null))["refacturar"]
            : [];
        $anuladas = $this->anularFacturas($ventas);
        try {
            /** @var array{traslado: string, movidos: int, salidas: list<int>} $resultado */
            $resultado = $this->transaccion->ejecutar(fn() => $this->aplicar($origenId, $solicitud, $ventas));
        } catch (\Throwable $e) {
            $this->porCertificar($anuladas);
            // 23P01: la exclusión de asientos (ADR-030) al confirmar; la comprobación previa no lo vio. No cambió nada.
            if ($e instanceof DriverException && $e->getSQLState() === "23P01") {
                throw new SalidaRechazada("Un asiento elegido ya está ocupado. Recargue y vuelva a intentarlo.", "asiento_ocupado", 409);
            }

            throw $e;
        }

        return $resultado + ["facturas" => array_values(array_filter(array_map(fn(int $id) => $this->certificar($id), $ventas)))];
    }

    /** Pasar pasajeros a una salida de otra empresa. */
    private function entreEmpresas(int $origenId, SolicitudTraslado $s): bool
    {
        if ($s->esCambioDeBus() || $s->salidaId === null) {
            return false;
        }
        $origen = $this->em->find(Salida::class, $origenId);
        $destino = $this->em->find(Salida::class, $s->salidaId);

        return $origen !== null && $destino !== null && $origen->getEmpresa() !== $destino->getEmpresa();
    }

    /**
     * Anula en el certificador las facturas de las ventas. Si una falla no se
     * traslada nada: las que ya se anularon quedan por certificar de nuevo.
     *
     * @param list<int> $ventas
     *
     * @return list<int> las que se anularon aquí
     *
     * @throws SalidaRechazada
     */
    private function anularFacturas(array $ventas): array
    {
        $anuladas = [];
        foreach ($ventas as $id) {
            $venta = $this->em->find(BoletoVenta::class, $id);
            $factura = $venta?->getFactura();
            if ($factura === null || $factura->isAnulada()) {
                continue;
            }
            try {
                $this->facturador->anular($venta, self::MOTIVO_ANULACION);
                $this->em->flush();
                $anuladas[] = $id;
            } catch (CertificacionFallida $e) {
                $this->porCertificar($anuladas);

                throw new SalidaRechazada(sprintf("No se pudo anular la factura de la venta %d en el certificador: %s No se trasladó nada.", $id, $e->getMessage()), "factura", 502);
            }
        }

        return $anuladas;
    }

    /**
     * Ventas con la factura ya anulada que no llegaron a trasladarse: quedan
     * por certificar (documento nuevo, por la empresa de siempre).
     *
     * @param list<int> $ventas
     */
    private function porCertificar(array $ventas): void
    {
        foreach ($ventas as $id) {
            $venta = $this->em->find(BoletoVenta::class, $id);
            if ($venta?->getFactura()?->isAnulada()) {
                $venta->setFactura(null)->setNumeroAcceso(null)->setEstadoFacturacion(EstadoFacturacion::PENDIENTE)->setErrorFacturacion(null);
            }
        }
        $this->em->flush();
        if ($ventas !== []) {
            $this->logger->error("Traslado entre empresas sin guardar: las ventas {ventas} quedaron con la factura anulada y por certificar.", ["ventas" => implode(", ", $ventas)]);
        }
    }

    /**
     * Factura nueva de una venta que cambió de empresa (la emite la empresa
     * de su salida nueva). Si falla, queda por certificar (la reintenta el
     * cron). Null si la venta no estaba por certificar.
     *
     * @return ?array{venta: int, factura: ?array{serie: ?string, numero: ?int}, error: ?string}
     */
    private function certificar(int $id): ?array
    {
        $venta = $this->em->find(BoletoVenta::class, $id);
        if ($venta === null || $venta->getEstadoFacturacion() !== EstadoFacturacion::PENDIENTE) {
            return null;
        }
        try {
            $factura = $this->facturador->certificar($venta);
            $this->em->flush();

            return ["venta" => $id, "factura" => ["serie" => $factura->getSerie(), "numero" => $factura->numeroDte()], "error" => null];
        } catch (CertificacionFallida $e) {
            $venta->setErrorFacturacion($e->getMessage());
            $this->em->flush();
            $this->logger->warning("La factura de la venta {venta} (traslado a otra empresa) no se certificó: {error}", ["venta" => $id, "error" => $e->getMessage()]);

            return ["venta" => $id, "factura" => null, "error" => $e->getMessage()];
        }
    }

    /**
     * @param ?list<int> $refacturar ventas que cambian de empresa, con la factura ya anulada; null: solo comprobar
     *
     * @return array{traslado: string, movidos: int, salidas: list<int>}|array{refacturar: list<int>} con null, las ventas que cambiarían de empresa
     */
    private function aplicar(int $origenId, SolicitudTraslado $s, ?array $refacturar): array
    {
        $ids = array_values(array_unique(array_filter([$origenId, $s->salidaId])));
        sort($ids);
        $bloqueadas = [];
        foreach ($ids as $id) {
            $bloqueadas[$id] = $this->em->find(Salida::class, $id, LockMode::PESSIMISTIC_WRITE)
                ?? throw new SalidaRechazada("La salida #{$id} no existe.", "salida_inexistente", 404);
        }
        $origen = $bloqueadas[$origenId];
        ReglasTraslado::exigirTrasladable($origen);
        $destino = $s->salidaId !== null ? $bloqueadas[$s->salidaId] : null;
        $bus = null;
        if ($s->esCambioDeBus()) {
            $bus = $this->busNuevo($origen, (int) $s->busId);
            if (($choque = $this->choque($origen, $bus)) !== null) {
                throw new SalidaRechazada(sprintf("El bus %s está en otro viaje a esa hora (salida #%d).", $bus->getCodigo(), $choque["id"]), "conflicto", 409);
            }
            $salidas = [$origen];
        } else {
            $this->exigirDestino($origen, $destino);
            $salidas = [$origen, $destino];
        }
        $boletos = [];
        foreach ($this->boletos($salidas) as $b) {
            $boletos[(int) $b->getId()] = $b;
        }
        if ($bus !== null) {
            $this->exigirEmpresaDelBus($origen, $bus, count($boletos));
            $faltan = array_diff_key($boletos, $s->movimientos);
            if ($faltan !== []) {
                throw new SalidaRechazada(sprintf("Quedan %d boleto(s) en el bus anterior: todos deben pasar al bus nuevo.", count($faltan)), "boletos_sin_asiento");
            }
        }

        /** @var array<int, Salida> $porId */
        $porId = [];
        foreach ($salidas as $sal) {
            $porId[(int) $sal->getId()] = $sal;
        }
        /** @var array<int, Asiento> $asientos */
        $asientos = [];
        foreach ($this->em->getRepository(Asiento::class)->findBy(["id" => array_column($s->movimientos, "asiento")]) as $a) {
            $asientos[(int) $a->getId()] = $a;
        }
        $itinerarios = $this->itinerarios->deSalidas($salidas);
        /** @var array<int, array{boleto: BoletoAsiento, asiento: Asiento, salida: Salida, sube: int, baja: int}> $finales */
        $finales = [];
        foreach ($boletos as $id => $b) {
            $finales[$id] = ["boleto" => $b, "asiento" => $b->getAsiento(), "salida" => $b->getSalida(), "sube" => (int) $b->getOrdenSube(), "baja" => (int) $b->getOrdenBaja()];
        }
        foreach ($s->movimientos as $boletoId => $m) {
            $b = $boletos[$boletoId] ?? throw new SalidaRechazada("El boleto {$boletoId} no está vivo en estas salidas.", "boleto_ajeno");
            $hacia = $porId[$m["salida"] ?? $origenId] ?? throw new SalidaRechazada("El boleto {$boletoId} solo puede quedar en una de las salidas del traslado.", "salida_ajena");
            $a = $asientos[$m["asiento"]] ?? null;
            // En el cambio de bus, el bus nuevo; si no, el de la salida a la que va.
            if ($a === null || $a->getBus() !== ($bus ?? $hacia->getBus())) {
                throw new SalidaRechazada("El asiento elegido para el boleto {$boletoId} no es del bus de esa salida.", "asiento_ajeno");
            }
            $tramo = $itinerarios[$hacia->getId()]->tramo((int) $b->getTrayecto()->getId());
            if ($tramo === null) {
                throw new SalidaRechazada(sprintf("El boleto %d (%s) no viaja en la salida #%d: su ruta no pasa por esas paradas en ese orden.", $boletoId, self::trayecto($b), $hacia->getId()), "trayecto_ajeno");
            }
            $finales[$boletoId] = ["boleto" => $b, "asiento" => $a, "salida" => $hacia, "sube" => $tramo->desde, "baja" => $tramo->hasta];
        }
        if ($bus !== null) {
            foreach ($finales as $id => $f) {
                if ($f["asiento"]->getBus() !== $bus) {
                    throw new SalidaRechazada("El boleto {$id} sigue en el bus anterior.", "boletos_sin_asiento");
                }
            }
        }

        $ocupaciones = array_map(static fn(array $f) => [
            "clave" => "b" . $f["boleto"]->getId(),
            "salida" => (int) $f["salida"]->getId(),
            "asiento" => (int) $f["asiento"]->getId(),
            "sube" => $f["sube"],
            "baja" => $f["baja"],
        ], array_values($finales));
        // Las reservas web vigentes no se mueven: en el cambio de bus quedan en el bus anterior (se tratan después).
        if ($bus === null) {
            foreach ($this->reservas($salidas) as $salidaId => $lista) {
                foreach ($lista as $i => $r) {
                    $ocupaciones[] = ["clave" => "r{$salidaId}-{$i}", "salida" => $salidaId, "asiento" => $r["asiento"], "sube" => $r["sube"], "baja" => $r["baja"]];
                }
            }
        }
        $choques = ReglasTraslado::choques($ocupaciones);
        if ($choques !== []) {
            $numeros = [];
            foreach ($choques as $c) {
                $boleto = str_starts_with($c[0], "b") ? $c[0] : $c[1];
                $f = $finales[(int) substr($boleto, 1)] ?? null;
                $numeros[] = $f !== null ? sprintf("%d (salida #%d)", $f["asiento"]->getNumero(), $c["salida"]) : "#{$c['asiento']}";
            }
            throw new SalidaRechazada("Dos pasajeros quedarían en el mismo asiento: " . implode(", ", array_unique($numeros)) . ".", "asiento_ocupado", 409);
        }

        $this->exigirSincronizable($finales);
        $cambian = $this->ventasEntreEmpresas($finales, $refacturar);
        if ($refacturar === null) {
            return ["refacturar" => $cambian];
        }

        $this->em->getConnection()->executeStatement("SET CONSTRAINTS ex_boleto_asiento_tramo DEFERRED");
        $traslado = Uuid::v7()->toRfc4122();
        $modo = $bus !== null ? self::MODO_BUS : self::MODO_SALIDA;
        $movidos = 0;
        foreach ($finales as $f) {
            $b = $f["boleto"];
            if ($b->getAsiento() === $f["asiento"] && $b->getSalida() === $f["salida"]) {
                continue;
            }
            $this->bitacora->anotar($b, ["traslado" => $traslado, "modo" => $modo]);
            $b->setAsiento($f["asiento"])->setSalida($f["salida"])->ocuparTramo($f["sube"], $f["baja"]);
            ++$movidos;
        }
        if ($bus !== null) {
            $this->bitacora->anotar($origen, ["traslado" => $traslado, "boletosTrasladados" => $movidos]);
            $origen->setBus($bus);
        }
        $this->em->flush();
        if ($bus !== null) {
            $this->pasarReservas($origen, $bus);
        }
        foreach ($salidas as $sal) {
            $salidaId = (int) $sal->getId();
            $this->transaccion->despuesDeConfirmar(fn() => $this->ocupacion->cambio($salidaId));
        }

        return ["traslado" => $traslado, "movidos" => $movidos, "salidas" => array_map(static fn(Salida $x) => (int) $x->getId(), $salidas)];
    }

    /**
     * Cambio de bus: las reservas web de la salida pasan al asiento del mismo
     * número del bus nuevo si está libre para su tramo; las demás se borran
     * (la compra en curso no podrá terminar con ese asiento).
     */
    private function pasarReservas(Salida $salida, Bus $bus): void
    {
        $db = $this->em->getConnection();
        $params = ["salida" => $salida->getId(), "bus" => $bus->getId()];
        $db->executeStatement(
            "UPDATE reserva_asiento r SET asiento_id = nuevo.id
               FROM asiento viejo, asiento nuevo
              WHERE r.salida_id = :salida AND viejo.id = r.asiento_id AND viejo.bus_id <> :bus
                AND nuevo.bus_id = :bus AND nuevo.numero = viejo.numero
                AND NOT EXISTS (
                    SELECT 1 FROM boleto_asiento b
                     WHERE b.salida_id = r.salida_id AND b.asiento_id = nuevo.id
                       AND b.estado NOT IN ('anulado', 'reasignado', 'cancelado', 'pospuesto')
                       AND int4range(b.orden_sube, b.orden_baja) && int4range(r.orden_sube, r.orden_baja))",
            $params,
        );
        $db->executeStatement(
            "DELETE FROM reserva_asiento r USING asiento a WHERE r.salida_id = :salida AND a.id = r.asiento_id AND a.bus_id <> :bus",
            $params,
        );
    }

    /**
     * Mientras se sincroniza con el legado (ADR-042), un boleto que también
     * está allá solo puede quedar en el mismo número y la misma salida (como
     * el cambio de bus por molde, ADR-031): la sincronización no lleva el
     * cambio de asiento y allá el número nuevo seguiría libre para venderse.
     *
     * @param array<int, array{boleto: BoletoAsiento, asiento: Asiento, salida: Salida, sube: int, baja: int}> $finales
     */
    private function exigirSincronizable(array $finales): void
    {
        if (!$this->sincronizacion->activo()) {
            return;
        }
        $bloqueados = [];
        foreach ($finales as $id => $f) {
            $b = $f["boleto"];
            if ($b->getLegacyId() !== null && ($f["salida"] !== $b->getSalida() || $f["asiento"]->getNumero() !== $b->getAsiento()->getNumero())) {
                $bloqueados[] = sprintf("%d (asiento %d)", $id, $b->getAsiento()->getNumero());
            }
        }
        if ($bloqueados !== []) {
            throw new SalidaRechazada(
                "Estos boletos también están en el sistema anterior y, mientras la sincronización esté encendida, solo pueden quedar en el mismo número de asiento y la misma salida: " . implode(", ", $bloqueados) . ".",
                "sincronizacion",
                409,
            );
        }
    }

    private function busNuevo(Salida $origen, int $busId): Bus
    {
        $bus = $this->esquemas->buses([$busId], Capacidad::SALIDA_EDITAR)[$busId];
        if ($bus === $origen->getBus()) {
            throw new SalidaRechazada("La salida ya tiene ese bus.", "sin_cambio");
        }
        if ($bus->getAsientos()->isEmpty()) {
            throw new SalidaRechazada(sprintf("El bus %s no tiene croquis con asientos.", $bus->getCodigo()), "sin_croquis");
        }

        return $bus;
    }

    /** Con boletos vendidos, el bus nuevo es de la misma empresa: la venta y su factura son de ella. */
    private function exigirEmpresaDelBus(Salida $origen, Bus $bus, int $boletos): void
    {
        if ($boletos > 0 && $bus->getEmpresa()?->getId() !== $origen->getEmpresa()?->getId()) {
            throw new SalidaRechazada(sprintf("El bus %s es de otra empresa: con boletos vendidos solo se cambia por uno de la misma.", $bus->getCodigo()), "empresa_distinta");
        }
    }

    private function exigirDestino(Salida $origen, ?Salida $destino): void
    {
        if ($destino === null) {
            throw new SalidaRechazada("La salida de destino no existe.", "salida_inexistente", 404);
        }
        if ($destino === $origen) {
            throw new SalidaRechazada("Elija otra salida: los pasajeros ya están en esta.", "sin_cambio");
        }
        ReglasTraslado::exigirTrasladable($destino);
    }

    /**
     * Entre empresas pasan todos los boletos facturables de la venta, y solo
     * las ventas cuya factura ya se anuló (`$refacturar`; null al solo
     * comprobar). Esas quedan por certificar: documento nuevo, sin el acceso
     * de contingencia de la empresa anterior.
     *
     * @param array<int, array{boleto: BoletoAsiento, asiento: Asiento, salida: Salida, sube: int, baja: int}> $finales
     * @param ?list<int>                                                                                        $refacturar
     *
     * @return list<int> las ventas que cambian de empresa
     *
     * @throws SalidaRechazada
     */
    private function ventasEntreEmpresas(array $finales, ?array $refacturar): array
    {
        $cambian = [];
        foreach ($finales as $f) {
            if ($f["salida"]->getEmpresa() !== $f["boleto"]->getSalida()->getEmpresa()) {
                $cambian[(int) $f["boleto"]->getBoletoVenta()->getId()] = $f["boleto"]->getBoletoVenta();
            }
        }
        if ($refacturar !== null && array_diff(array_keys($cambian), $refacturar) !== []) {
            throw new SalidaRechazada("Las salidas cambiaron mientras se preparaba el traslado. Recargue y vuelva a intentarlo.", "conflicto", 409);
        }
        if ($cambian !== []) {
            $boletos = [];
            foreach ($cambian as $id => $venta) {
                foreach ($venta->getAsientos() as $b) {
                    if (!in_array($b->getEstado(), [EstadoBoletoAsiento::ANULADO, EstadoBoletoAsiento::REASIGNADO], true)) {
                        $salida = $finales[(int) $b->getId()]["salida"] ?? $b->getSalida();
                        $boletos[] = ["venta" => $id, "empresa" => $salida->getEmpresa()?->getId()];
                    }
                }
            }
            $partidas = ReglasTraslado::ventasPartidas($boletos);
            if ($partidas !== []) {
                throw new SalidaRechazada(
                    "A otra empresa pasan todos los boletos de la venta juntos (su factura es de una sola empresa). Quedarían repartidas las ventas " . implode(", ", $partidas) . ".",
                    "venta_partida",
                );
            }
        }
        foreach ($refacturar ?? [] as $id) {
            $venta = $cambian[$id] ?? $this->em->find(BoletoVenta::class, $id);
            if ($venta?->getFactura()?->isAnulada()) {
                $venta->setFactura(null)->setNumeroAcceso(null)->setEstadoFacturacion(EstadoFacturacion::PENDIENTE)->setErrorFacturacion(null);
            } elseif (isset($cambian[$id]) && $venta->getEstadoFacturacion() === EstadoFacturacion::PENDIENTE) {
                $venta->setNumeroAcceso(null);
            }
        }

        return array_keys($cambian);
    }

    /** @return array{id: int, nombre: ?string}|null */
    private static function empresa(Salida $s): ?array
    {
        $e = $s->getEmpresa();

        return $e === null ? null : ["id" => (int) $e->getId(), "nombre" => $e->getNombreCorto()];
    }

    /**
     * Si el bus está en otro viaje a la hora de la salida.
     *
     * @return array<string, mixed>|null
     */
    private function choque(Salida $salida, Bus $bus): ?array
    {
        $fecha = \DateTimeImmutable::createFromMutable($salida->getFecha());
        $agenda = $this->agendas->de([(int) $bus->getId()], $fecha, $fecha->modify("+3 days"), [(int) $salida->getId()]);
        $choque = $agenda->choque((int) $bus->getId(), $fecha, $salida->getRuta()->duracionPara($bus->getClase()));

        return is_array($choque) ? array_diff_key($choque, ["rutaId" => true]) : null;
    }

    /**
     * Boletos vivos de las salidas, con lo que pinta la pantalla.
     *
     * @param list<Salida> $salidas
     *
     * @return list<BoletoAsiento>
     */
    private function boletos(array $salidas): array
    {
        return $this->em->createQueryBuilder()
            ->select("b", "a", "t", "o", "d", "c", "v", "vc")
            ->from(BoletoAsiento::class, "b")
            ->join("b.asiento", "a")
            ->join("b.trayecto", "t")
            ->join("t.origen", "o")
            ->join("t.destino", "d")
            ->join("b.boletoVenta", "v")
            ->leftJoin("b.cliente", "c")
            ->leftJoin("v.cliente", "vc")
            ->where("b.salida IN (:salidas)")
            ->andWhere("b.estado NOT IN (:libres)")
            ->setParameter("salidas", $salidas)
            ->setParameter("libres", EstadoBoletoAsiento::liberanAsiento())
            ->orderBy("a.numero", "ASC")
            ->addOrderBy("b.ordenSube", "ASC")
            ->getQuery()
            ->getResult();
    }

    /**
     * Reservas web vigentes por salida: ocupan su asiento y no se mueven.
     *
     * @param list<Salida> $salidas
     *
     * @return array<int, list<array{asiento: int, sube: int, baja: int}>>
     */
    private function reservas(array $salidas): array
    {
        $filas = $this->em->createQueryBuilder()
            ->select("IDENTITY(r.salida) AS salida", "IDENTITY(r.asiento) AS asiento", "r.ordenSube AS sube", "r.ordenBaja AS baja")
            ->from(ReservaAsiento::class, "r")
            ->where("r.salida IN (:salidas)")
            ->andWhere("r.expiraEn > :ahora")
            ->setParameter("salidas", $salidas)
            ->setParameter("ahora", $this->reloj->now())
            ->getQuery()
            ->getArrayResult();
        $porSalida = [];
        foreach ($filas as $f) {
            $porSalida[(int) $f["salida"]][] = ["asiento" => (int) $f["asiento"], "sube" => (int) $f["sube"], "baja" => (int) $f["baja"]];
        }

        return $porSalida;
    }

    /**
     * @param array<int, Itinerario> $itinerarios por salida
     *
     * @return array<string, mixed>
     */
    private function vistaBoleto(BoletoAsiento $b, array $itinerarios): array
    {
        $venta = $b->getBoletoVenta();
        $cliente = $b->getCliente() ?? $venta->getCliente();
        $tramos = [];
        foreach ($itinerarios as $salidaId => $it) {
            $t = $it->tramo((int) $b->getTrayecto()->getId());
            $tramos[(string) $salidaId] = $t === null ? null : [$t->desde, $t->hasta];
        }

        return [
            "id" => (int) $b->getId(),
            "salida" => (int) $b->getSalida()->getId(),
            "asiento" => (int) $b->getAsiento()->getId(),
            "numero" => (int) $b->getAsiento()->getNumero(),
            "pasajero" => $cliente instanceof Cliente ? $cliente->getNombreCompleto() : "—",
            "documento" => $cliente?->getNumeroDocumento(),
            "trayecto" => self::trayecto($b),
            "estado" => $b->getEstado()->value,
            "canal" => $venta->getCanal()->value,
            "venta" => (int) $venta->getId(),
            "legado" => $b->getLegacyId() !== null,
            "tramos" => $tramos,
        ];
    }

    private static function trayecto(BoletoAsiento $b): string
    {
        return sprintf("%s → %s", $b->getTrayecto()->getOrigen()?->getNombre() ?? "?", $b->getTrayecto()->getDestino()?->getNombre() ?? "?");
    }

    /**
     * Asientos del bus de cada salida.
     *
     * @param list<int> $salidaIds
     *
     * @return array<int, int>
     */
    private function capacidades(array $salidaIds): array
    {
        if ($salidaIds === []) {
            return [];
        }
        $filas = $this->em->getConnection()->fetchAllKeyValue(
            "SELECT s.id, COUNT(a.id) FROM salida s JOIN asiento a ON a.bus_id = s.bus_id WHERE s.id IN (:ids) GROUP BY s.id",
            ["ids" => $salidaIds],
            ["ids" => \Doctrine\DBAL\ArrayParameterType::INTEGER],
        );

        return array_map(intval(...), $filas);
    }
}
