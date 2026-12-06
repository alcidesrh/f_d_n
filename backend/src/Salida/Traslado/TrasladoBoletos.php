<?php

declare(strict_types=1);

namespace App\Salida\Traslado;

use App\Acceso\Capacidad;
use App\Bitacora\RegistradorBitacora;
use App\Croquis\CroquisBus;
use App\Entity\Asiento;
use App\Entity\BoletoAsiento;
use App\Entity\Bus;
use App\Entity\Cliente;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\ReservaAsiento;
use App\Entity\Salida;
use App\Salida\AgendaFlota;
use App\Salida\AsientosVendidos;
use App\Salida\Esquemas;
use App\Salida\SalidaRechazada;
use App\Salida\VistaSalida;
use App\Sincronizacion\Interruptor;
use App\Venta\Itinerario;
use App\Venta\Itinerarios;
use App\Venta\PublicadorOcupacion;
use App\Venta\Transaccion;
use Doctrine\DBAL\Exception\DriverException;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Traslado de boletos (ADR-079), en dos formas:
 *
 * - **Cambio de bus**: la salida toma otro bus (cualquier distribución) y sus
 *   boletos pasan a los asientos que se eligieron en el bus nuevo; en el
 *   anterior no puede quedar ninguno.
 * - **Pasar pasajeros a otra salida** (de la misma empresa): boletos de una
 *   salida pasan a asientos de la otra, en los dos sentidos.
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

    /** Hasta cuánto antes y después de la salida se ofrecen otras para pasar pasajeros. */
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
     * Salidas a las que se pueden pasar pasajeros: de la misma empresa, antes
     * de salir, con bus y cerca de la fecha de la origen. `compatibles`:
     * cuántos boletos de la origen viajan también en ella (su trayecto es un
     * par de sus paradas).
     *
     * @return list<array<string, mixed>>
     */
    public function candidatas(Salida $origen): array
    {
        ReglasTraslado::exigirTrasladable($origen);
        $fecha = \DateTimeImmutable::createFromMutable($origen->getFecha());
        /** @var list<Salida> $salidas */
        $salidas = $this->em->createQueryBuilder()
            ->select("s", "r", "b")
            ->from(Salida::class, "s")
            ->join("s.ruta", "r")
            ->join("s.bus", "b")
            ->where("s.empresa = :empresa")
            ->andWhere("s.estado IN (:estados)")
            ->andWhere("s.id != :origen")
            ->andWhere("s.fecha BETWEEN :desde AND :hasta")
            ->setParameter("empresa", $origen->getEmpresa())
            ->setParameter("estados", array_map(static fn($e) => $e->value, ReglasTraslado::ESTADOS))
            ->setParameter("origen", $origen->getId())
            ->setParameter("desde", $fecha->modify(self::VENTANA_ANTES))
            ->setParameter("hasta", $fecha->modify(self::VENTANA_DESPUES))
            ->orderBy("s.fecha", "ASC")
            ->getQuery()
            ->getResult();
        usort($salidas, static fn(Salida $a, Salida $b) => abs($a->getFecha()->getTimestamp() - $fecha->getTimestamp()) <=> abs($b->getFecha()->getTimestamp() - $fecha->getTimestamp()));
        $salidas = array_slice($salidas, 0, self::MAX_CANDIDATAS);

        $trayectos = array_map(static fn(BoletoAsiento $b) => (int) $b->getTrayecto()->getId(), $this->boletos([$origen]));
        $itinerarios = $this->itinerarios->deSalidas($salidas);
        $ids = array_map(static fn(Salida $s) => (int) $s->getId(), $salidas);
        $vendidos = $ids === [] ? [] : $this->vendidos->porSalida($ids);
        $capacidad = $this->capacidades($ids);

        $lista = array_map(static fn(Salida $s) => VistaSalida::referencia($s) + [
            "estado" => $s->getEstado()->value,
            "compatibles" => count(array_filter($trayectos, static fn(int $t) => $itinerarios[$s->getId()]->contieneTrayecto($t))),
            "vendidos" => $vendidos[$s->getId()] ?? 0,
            "capacidad" => $capacidad[$s->getId()] ?? 0,
        ], $salidas);
        usort($lista, static fn(array $a, array $b) => strcmp((string) $a["fecha"], (string) $b["fecha"]));

        return $lista;
    }

    /**
     * Guarda el traslado.
     *
     * @return array{traslado: string, movidos: int, salidas: list<int>}
     *
     * @throws SalidaRechazada
     */
    public function guardar(int $origenId, SolicitudTraslado $solicitud): array
    {
        try {
            return $this->transaccion->ejecutar(fn() => $this->aplicar($origenId, $solicitud));
        } catch (DriverException $e) {
            // 23P01: la exclusión de asientos (ADR-030) al confirmar; la comprobación previa no lo vio. No cambió nada.
            if ($e->getSQLState() !== "23P01") {
                throw $e;
            }

            throw new SalidaRechazada("Un asiento elegido ya está ocupado. Recargue y vuelva a intentarlo.", "asiento_ocupado", 409);
        }
    }

    /** @return array{traslado: string, movidos: int, salidas: list<int>} */
    private function aplicar(int $origenId, SolicitudTraslado $s): array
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
        if ($destino->getEmpresa()?->getId() !== $origen->getEmpresa()?->getId()) {
            throw new SalidaRechazada("La salida elegida es de otra empresa: solo se pasan pasajeros entre salidas de la misma empresa.", "empresa_distinta");
        }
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
