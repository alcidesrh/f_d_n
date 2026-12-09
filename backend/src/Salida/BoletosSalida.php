<?php

declare(strict_types=1);

namespace App\Salida;

use App\Entity\BoletoAsiento;
use App\Entity\Cliente;
use App\Entity\Enum\CanalVenta;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Salida;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Los boletos de una salida para "Ver", agrupados:
 *
 * - `vigentes` (ocupan asiento): por estación (facturados, cortesía, voucher),
 *   página web y agencia.
 * - `reasignados`: los que vinieron de otra salida (`recibidos`) y los que se
 *   fueron a otra (`enviados`); los cambios de asiento en la misma salida no cuentan.
 * - `anulados`.
 *
 * Cada fila: id, asiento, quién vendió, cliente y cuándo se creó el boleto
 * (en uno reasignado, cuando se reasignó).
 */
final class BoletosSalida
{
    public function __construct(
        private readonly EntityManagerInterface $em,
    ) {}

    /** @return array<string, mixed> */
    public function de(Salida $salida): array
    {
        /** @var list<BoletoAsiento> $boletos */
        $boletos = $this->em->createQueryBuilder()
            ->select("b", "a", "v", "u", "c", "vc", "est", "ag", "r", "rs")
            ->from(BoletoAsiento::class, "b")
            ->join("b.asiento", "a")
            ->join("b.boletoVenta", "v")
            ->leftJoin("v.usuario", "u")
            ->leftJoin("b.cliente", "c")
            ->leftJoin("v.cliente", "vc")
            ->leftJoin("v.estacion", "est")
            ->leftJoin("v.agencia", "ag")
            ->leftJoin("b.reasignadoDe", "r")
            ->leftJoin("r.salida", "rs")
            ->where("b.salida = :salida")
            ->setParameter("salida", $salida)
            ->getQuery()
            ->getResult();

        /** @var list<array{viejo: int, id: int, fecha: \DateTime}> $destinos */
        $destinos = $this->em->createQueryBuilder()
            ->select("IDENTITY(n.reasignadoDe) AS viejo", "s.id", "s.fecha")
            ->from(BoletoAsiento::class, "n")
            ->join("n.reasignadoDe", "r")
            ->join("n.salida", "s")
            ->where("r.salida = :salida")
            ->andWhere("n.salida <> :salida")
            ->setParameter("salida", $salida)
            ->getQuery()
            ->getArrayResult();
        $haciaSalida = [];
        foreach ($destinos as $d) {
            $haciaSalida[(int) $d["viejo"]] = ["id" => (int) $d["id"], "fecha" => $d["fecha"]->format(DATE_ATOM)];
        }

        $filas = array_map(fn(BoletoAsiento $b) => self::fila($b, (int) $salida->getId(), $haciaSalida[(int) $b->getId()] ?? null), $boletos);

        return self::agrupar($filas);
    }

    /**
     * @param array{id: int, fecha: string}|null $hacia
     *
     * @return array<string, mixed>
     */
    private static function fila(BoletoAsiento $b, int $salidaId, ?array $hacia): array
    {
        $venta = $b->getBoletoVenta();
        $cliente = $b->getCliente() ?? $venta->getCliente();
        $creado = $b->getCreatedAt() ?? $venta->getCreada();
        $origen = $b->getReasignadoDe()?->getSalida();

        return [
            "id" => (int) $b->getId(),
            "asiento" => $b->getAsiento()->getNumero(),
            "usuario" => DetalleSalida::quien($venta->getUsuario()),
            "cliente" => $cliente instanceof Cliente ? $cliente->getNombreCompleto() : null,
            "creado" => $creado?->format(DATE_ATOM),
            "agencia" => $venta->getAgencia()?->getNombre(),
            "estacion" => $venta->getEstacion()?->getNombre(),
            "canal" => $venta->getCanal()->value,
            "sinCobro" => match (true) {
                $venta->isCortesia() => "cortesia",
                $venta->isVoucher() => "voucher",
                default => null,
            },
            "estado" => $b->getEstado()->value,
            "desde" => $origen !== null && $origen->getId() !== $salidaId ? ["id" => (int) $origen->getId(), "fecha" => $origen->getFecha()->format(DATE_ATOM)] : null,
            "hacia" => $b->getEstado() === EstadoBoletoAsiento::REASIGNADO ? $hacia : null,
        ];
    }

    /**
     * @param list<array<string, mixed>> $filas como las de `fila()`
     *
     * @return array<string, mixed>
     */
    public static function agrupar(array $filas): array
    {
        usort($filas, static fn(array $a, array $b) => [$a["asiento"], $a["id"]] <=> [$b["asiento"], $b["id"]]);
        $quitar = static fn(array $f, string ...$campos) => array_diff_key($f, array_flip(["estacion", "canal", "sinCobro", "estado", "desde", "hacia", ...$campos]));

        $estaciones = [];
        $web = [];
        $agencias = [];
        $recibidos = [];
        $enviados = [];
        $anulados = [];
        foreach ($filas as $f) {
            if ($f["desde"] !== null) {
                $recibidos[] = [...$quitar($f, "agencia"), "salida" => $f["desde"]];
            }
            if ($f["hacia"] !== null) {
                $enviados[] = [...$quitar($f, "agencia"), "salida" => $f["hacia"]];
            }
            if ($f["estado"] === EstadoBoletoAsiento::ANULADO->value) {
                $anulados[] = $quitar($f, "agencia");
            }
            if (in_array($f["estado"], EstadoBoletoAsiento::liberanAsiento(), true)) {
                continue;
            }
            if ($f["canal"] === CanalVenta::WEB->value) {
                $web[] = $quitar($f, "agencia", "usuario");
            } elseif ($f["canal"] === CanalVenta::AGENCIA->value) {
                $agencias[] = $quitar($f);
            } else {
                $nombre = $f["estacion"] ?? "Sin estación";
                $estaciones[$nombre] ??= ["estacion" => $nombre, "facturados" => [], "cortesia" => [], "voucher" => []];
                $estaciones[$nombre][$f["sinCobro"] ?? "facturados"][] = $quitar($f, "agencia");
            }
        }
        ksort($estaciones, SORT_NATURAL | SORT_FLAG_CASE);

        return [
            "vigentes" => ["estaciones" => array_values($estaciones), "web" => $web, "agencias" => $agencias],
            "reasignados" => ["recibidos" => $recibidos, "enviados" => $enviados],
            "anulados" => $anulados,
        ];
    }
}
