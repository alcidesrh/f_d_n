<?php

declare(strict_types=1);

namespace App\Venta\EnLinea\Modificacion;

use App\Entity\BoletoAsiento;
use App\Entity\BoletoVenta;
use App\Entity\Enum\CanalVenta;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoBoletoVenta;
use App\Entity\Enum\TransicionBoleto;
use App\Entity\Salida;
use App\Venta\Boleto\DatosBoleto;
use App\Venta\Boleto\Flujo\FlujoBoleto;
use App\Venta\EnLinea\AjustesPagina;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\HorasSalida;
use App\Venta\Mensaje\EnviarBoletoPorCorreo;
use App\Venta\PublicadorOcupacion;
use App\Venta\ReglasBoletos;
use App\Venta\ReglasVenta;
use App\Venta\Transaccion;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\Messenger\MessageBusInterface;

/**
 * El cliente pospone su viaje desde «Mis compras» y lo agenda después.
 *
 * - **Posponer**: los asientos que elige (emitidos, hasta
 *   `PoliticaModificacion::posponerMinutos` antes de la salida) pasan a
 *   `pospuesto`: el asiento queda libre y se vende a otro pasajero. La
 *   venta, su factura y el cobro de la tarjeta no cambian.
 * - **Agendar**: un boleto pospuesto pasa a otro asiento de una salida de
 *   la misma empresa que se venda en línea, al mismo precio que se pagó
 *   (precio en línea de hoy). El pospuesto queda `reasignado` y el nuevo
 *   nace en la misma venta; tampoco cambian la factura ni el cobro. No
 *   cuenta como una modificación del asiento.
 */
final class AgendaCompras
{
    private const MOTIVO_POSPONER = "Pospuesto por el cliente en la página";
    private const MOTIVO_AGENDAR = "Agendado por el cliente en la página";

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Transaccion $transaccion,
        private readonly ReglasVenta $reglas,
        private readonly AjustesPagina $ajustes,
        private readonly HorasSalida $horas,
        private readonly FlujoBoleto $flujo,
        private readonly PublicadorOcupacion $publicador,
        private readonly MessageBusInterface $bus,
        private readonly ClockInterface $reloj,
    ) {}

    /** Por qué el cliente no puede posponer ese boleto ahora, o null. */
    public function motivoNoPosponible(BoletoAsiento $b, PoliticaModificacion $politica, \DateTimeImmutable $ahora): ?string
    {
        if ($b->getEstado() !== EstadoBoletoAsiento::EMITIDO) {
            return null; // pospuesto o ya en viaje: no se ofrece
        }

        return $politica->motivoNoPosponible($this->subida($b), $ahora)
            ?? $this->flujo->rechazo($b, TransicionBoleto::POSPONER)?->getMessage();
    }

    /**
     * Pospone los boletos elegidos (al menos uno) de la venta.
     *
     * @param list<int> $boletoIds
     *
     * @return list<int> los boletos pospuestos
     *
     * @throws VentaRechazada
     */
    public function posponer(BoletoVenta $venta, array $boletoIds): array
    {
        self::exigirVentaWeb($venta);
        $boletoIds = array_values(array_unique(array_map(intval(...), $boletoIds)));
        if ($boletoIds === []) {
            throw new VentaRechazada("Elija al menos un asiento para posponer.", "sin_asientos");
        }
        $ventaId = (int) $venta->getId();

        $salidas = $this->transaccion->ejecutar(function () use ($ventaId, $boletoIds) {
            $boletos = $this->boletosDe($ventaId, $boletoIds);
            $this->bloquear(array_map(static fn(BoletoAsiento $b) => (int) $b->getSalida()->getId(), $boletos));
            $politica = $this->ajustes->politicaModificacion();
            $ahora = $this->reloj->now();
            foreach ($boletos as $b) {
                $this->em->refresh($b);
                if ($b->getEstado() !== EstadoBoletoAsiento::EMITIDO) {
                    throw new VentaRechazada(sprintf("El asiento %s ya no se puede posponer.", $b->getAsiento()->getNumero()), "no_posponible", 409);
                }
                $motivo = $this->motivoNoPosponible($b, $politica, $ahora);
                if ($motivo !== null) {
                    throw new VentaRechazada($motivo, "no_posponible", 409);
                }
                $this->flujo->aplicar($b, TransicionBoleto::POSPONER, ["motivo" => self::MOTIVO_POSPONER, "canal" => CanalVenta::WEB->value]);
            }
            $this->em->flush();

            return array_values(array_unique(array_map(static fn(BoletoAsiento $b) => (int) $b->getSalida()->getId(), $boletos)));
        });

        foreach ($salidas as $id) {
            $this->publicador->cambio($id);
        }

        return $boletoIds;
    }

    /**
     * Agenda boletos pospuestos de la venta: cada uno a su salida, trayecto y
     * asiento (`cambios` de la solicitud; no se agregan asientos).
     *
     * @return list<int> los boletos nuevos
     *
     * @throws VentaRechazada
     */
    public function agendar(BoletoVenta $venta, SolicitudModificacion $s, string $correo): array
    {
        self::exigirVentaWeb($venta);
        if ($s->nuevos !== [] || $s->cambios === []) {
            throw new VentaRechazada("Elija el nuevo asiento de cada boleto pendiente.", "sin_cambio");
        }
        $ventaId = (int) $venta->getId();

        $r = $this->transaccion->ejecutar(function () use ($ventaId, $s) {
            $boletos = $this->boletosDe($ventaId, array_column($s->cambios, "boleto"));
            $origenes = array_map(static fn(BoletoAsiento $b) => (int) $b->getSalida()->getId(), $boletos);
            $this->bloquear([...$origenes, ...$s->salidasDestino()]);
            $porId = [];
            foreach ($boletos as $b) {
                $this->em->refresh($b);
                $porId[(int) $b->getId()] = $b;
            }

            $plan = [];
            foreach ($s->cambios as $c) {
                $b = $porId[$c["boleto"]];
                if ($b->getEstado() !== EstadoBoletoAsiento::POSPUESTO) {
                    throw new VentaRechazada(sprintf("El asiento %s no está pendiente de agendar.", $b->getAsiento()->getNumero()), "no_agendable", 409);
                }
                $destino = $this->em->find(Salida::class, $c["salida"]) ?? throw new VentaRechazada("La salida elegida ya no existe.", "no_encontrado", 404);
                ReglasBoletos::exigirEmpresaCompatible($b->getSalida(), $destino);
                $this->reglas->exigirVendibleEnLinea($destino);
                $trayecto = $this->reglas->trayecto($destino, $c["trayecto"] ?? (int) $b->getTrayecto()->getId());
                $asiento = $this->reglas->asientos($destino, [$c["asiento"]])[0];
                $precio = $this->reglas->cotizarEnLinea($destino, $trayecto, [$asiento], $this->ajustes->recargo())->precioDe($asiento);
                $pagado = $b->getPrecio();
                if ($pagado === null || !$precio->equals($pagado)) {
                    throw new VentaRechazada(sprintf(
                        "El asiento %s cuesta %s y su boleto %s: elija uno del mismo precio.",
                        $asiento->getNumero(),
                        DatosBoleto::importe($precio)["texto"] ?? "",
                        DatosBoleto::importe($pagado)["texto"] ?? "",
                    ), "precio_distinto", 409);
                }
                $plan[] = ["boleto" => $b, "salida" => $destino, "trayecto" => $trayecto, "tramo" => $this->reglas->tramo($destino, $trayecto), "asiento" => $asiento];
            }

            $nuevos = [];
            foreach ($plan as $p) {
                $this->flujo->aplicar($p["boleto"], TransicionBoleto::REASIGNAR, [
                    "haciaSalida" => $p["salida"]->getId(),
                    "haciaAsiento" => $p["asiento"]->getNumero(),
                    "motivo" => self::MOTIVO_AGENDAR,
                    "canal" => CanalVenta::WEB->value,
                ]);
            }
            $this->em->flush();
            $grupos = [];
            foreach ($plan as $p) {
                $grupos[$p["salida"]->getId() . "-" . $p["tramo"]->desde . "-" . $p["tramo"]->hasta][] = $p;
            }
            foreach ($grupos as $grupo) {
                $this->reglas->exigirDisponibles($grupo[0]["salida"], $grupo[0]["tramo"], array_map(static fn(array $p) => $p["asiento"], $grupo));
            }
            $venta = $this->em->find(BoletoVenta::class, $ventaId);
            foreach ($plan as $p) {
                /** @var BoletoAsiento $viejo */
                $viejo = $p["boleto"];
                $nuevo = (new BoletoAsiento())
                    ->setAsiento($p["asiento"])
                    ->setTrayecto($p["trayecto"])
                    ->ocuparTramo($p["tramo"]->desde, $p["tramo"]->hasta)
                    ->setSalida($p["salida"])
                    ->setCliente($viejo->getCliente())
                    ->setPrecio($viejo->getPrecio())
                    ->setObservacion($viejo->getObservacion())
                    ->setModificaciones($viejo->getModificaciones())
                    ->setReasignadoDe($viejo);
                $venta->addAsiento($nuevo);
                $this->em->persist($nuevo);
                $nuevos[] = $nuevo;
            }
            $this->em->flush();

            return [
                "nuevos" => array_map(static fn(BoletoAsiento $b) => (int) $b->getId(), $nuevos),
                "salidas" => array_values(array_unique([...$origenes, ...$s->salidasDestino()])),
            ];
        });

        foreach ($r["salidas"] as $id) {
            $this->publicador->cambio($id);
        }
        $this->bus->dispatch(new EnviarBoletoPorCorreo($ventaId, [], LlaveCliente::normalizar($correo)));

        return $r["nuevos"];
    }

    /** @throws VentaRechazada */
    private static function exigirVentaWeb(BoletoVenta $venta): void
    {
        if ($venta->getCanal() !== CanalVenta::WEB || $venta->getEstado() !== EstadoBoletoVenta::CONFIRMADA) {
            throw new VentaRechazada("Este viaje no se puede cambiar en línea.", "modificacion_cerrada", 409);
        }
    }

    /**
     * Los boletos pedidos, todos de la venta.
     *
     * @param list<int> $ids
     *
     * @return list<BoletoAsiento>
     *
     * @throws VentaRechazada
     */
    private function boletosDe(int $ventaId, array $ids): array
    {
        $boletos = $this->em->getRepository(BoletoAsiento::class)->findBy(["id" => $ids]);
        if (count($boletos) !== count(array_unique($ids))) {
            throw new VentaRechazada("Ese asiento no es de este viaje.", "viaje_no_encontrado", 404);
        }
        foreach ($boletos as $b) {
            if ($b->getBoletoVenta()->getId() !== $ventaId) {
                throw new VentaRechazada("Ese asiento no es de este viaje.", "viaje_no_encontrado", 404);
            }
        }

        return $boletos;
    }

    /** @param list<int> $salidaIds */
    private function bloquear(array $salidaIds): void
    {
        $salidaIds = array_values(array_unique($salidaIds));
        sort($salidaIds);
        foreach ($salidaIds as $id) {
            $this->em->find(Salida::class, $id, LockMode::PESSIMISTIC_WRITE);
        }
    }

    private function subida(BoletoAsiento $b): \DateTimeImmutable
    {
        return $this->horas->subida($b->getSalida(), (int) $b->getTrayecto()->getOrigen()->getId())["hora"];
    }
}
