<?php

declare(strict_types=1);

namespace App\Venta;

use App\Entity\BoletoAsiento;
use App\Entity\Enum\CanalVenta;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Salida;
use App\Entity\ReservaAsiento;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;

/**
 * Qué ocupa cada asiento de un salida: boletos vivos (no anulados ni
 * reasignados, incluidos los de ventas pendientes de factura) y reservas
 * web vigentes. Las reservas vencidas no cuentan aunque la fila siga ahí.
 */
final class Disponibilidad
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly ClockInterface $reloj,
    ) {}

    /**
     * @return list<Ocupante>
     */
    public function ocupantes(Salida $salida): array
    {
        return $this->ocupantesDeSalidas([(int) $salida->getId()])[(int) $salida->getId()] ?? [];
    }

    /**
     * Los ocupantes de varias salidas en dos consultas (no dos por salida):
     * para las listas que muestran la ocupación de cada una.
     *
     * @param list<int> $salidaIds
     *
     * @return array<int, list<Ocupante>> por id de salida; las que no tienen nada no aparecen
     */
    public function ocupantesDeSalidas(array $salidaIds): array
    {
        $salidaIds = array_values(array_unique($salidaIds));
        if ($salidaIds === []) {
            return [];
        }
        $vendidos = $this->em->createQueryBuilder()
            ->select(
                "IDENTITY(b.salida) AS salida",
                "IDENTITY(b.asiento) AS asiento",
                "b.ordenSube AS sube",
                "b.ordenBaja AS baja",
                "v.canal AS canal",
                "v.cortesia AS cortesia",
                "v.voucher AS voucher",
            )
            ->from(BoletoAsiento::class, "b")
            ->join("b.boletoVenta", "v")
            ->where("b.salida IN (:salidas)")
            ->andWhere("b.estado NOT IN (:libres)")
            ->setParameter("salidas", $salidaIds)
            ->setParameter("libres", EstadoBoletoAsiento::liberanAsiento())
            ->getQuery()
            ->getArrayResult();

        $reservas = $this->em->createQueryBuilder()
            ->select(
                "IDENTITY(r.salida) AS salida",
                "IDENTITY(r.asiento) AS asiento",
                "r.ordenSube AS sube",
                "r.ordenBaja AS baja",
                "r.token AS token",
            )
            ->from(ReservaAsiento::class, "r")
            ->where("r.salida IN (:salidas)")
            ->andWhere("r.expiraEn > :ahora")
            ->setParameter("salidas", $salidaIds)
            ->setParameter("ahora", $this->reloj->now())
            ->getQuery()
            ->getArrayResult();

        $porSalida = [];
        foreach ($vendidos as $f) {
            $canal = $f["canal"] instanceof CanalVenta ? $f["canal"] : CanalVenta::tryFrom((string) $f["canal"]);
            $porSalida[(int) $f["salida"]][] = new Ocupante(
                (int) $f["asiento"],
                (int) $f["sube"],
                (int) $f["baja"],
                Ocupante::VENDIDO,
                $canal,
                null,
                match (true) {
                    // Lo de agencia se cobró: el legado lo marca voucher por `voucher_agencia_id`.
                    (bool) $f["voucher"] && $canal !== CanalVenta::AGENCIA => Ocupacion::VOUCHER,
                    (bool) $f["cortesia"] => Ocupacion::CORTESIA,
                    default => null,
                },
            );
        }
        foreach ($reservas as $f) {
            $porSalida[(int) $f["salida"]][] = new Ocupante(
                (int) $f["asiento"],
                (int) $f["sube"],
                (int) $f["baja"],
                Ocupante::RESERVADO,
                null,
                (string) $f["token"],
            );
        }

        return $porSalida;
    }

    /**
     * Estado de los asientos ocupados del salida para un tramo.
     *
     * @return array<int, array{estado: string, canal: ?string, sinCobro: ?string}>
     */
    public function estados(Salida $salida, Tramo $tramo, ?string $tokenPropio = null): array
    {
        return Ocupacion::estados(
            $tramo,
            $this->ocupantes($salida),
            $tokenPropio,
        );
    }
}
