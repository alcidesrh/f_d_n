<?php

declare(strict_types=1);

namespace App\Salida\Traslado;

use App\Entity\Enum\EstadoSalida;
use App\Entity\Salida;
use App\Salida\SalidaRechazada;

/**
 * Reglas puras del traslado de boletos (ADR-079): qué salidas admiten
 * traslado, si la ocupación final deja dos boletos en el mismo asiento con
 * tramos que se solapan y si una venta quedaría repartida entre empresas.
 */
final class ReglasTraslado
{
    /** Antes de salir: programada o abordando (la avería suele verse al abordar). */
    public const ESTADOS = [EstadoSalida::PROGRAMADA, EstadoSalida::ABORDANDO];

    /** @throws SalidaRechazada */
    public static function exigirTrasladable(Salida $salida): void
    {
        if (!in_array($salida->getEstado(), self::ESTADOS, true)) {
            throw new SalidaRechazada(
                sprintf("La salida #%d está %s: solo se trasladan boletos de salidas programadas o abordando.", $salida->getId(), $salida->getEstado()->value),
                "estado_invalido",
                409,
            );
        }
        if ($salida->getBus() === null) {
            throw new SalidaRechazada(sprintf("La salida #%d no tiene bus.", $salida->getId()), "sin_bus", 409);
        }
    }

    /**
     * Pares de ocupaciones que chocan: mismo asiento de la misma salida con
     * tramos `[sube, baja)` que se solapan. `clave` identifica cada ocupación
     * (un boleto o una reserva) en el resultado.
     *
     * @param list<array{clave: string, salida: int, asiento: int, sube: int, baja: int}> $ocupaciones
     *
     * @return list<array{0: string, 1: string, asiento: int, salida: int}>
     */
    public static function choques(array $ocupaciones): array
    {
        $porAsiento = [];
        foreach ($ocupaciones as $o) {
            $porAsiento[$o["salida"] . ":" . $o["asiento"]][] = $o;
        }
        $choques = [];
        foreach ($porAsiento as $grupo) {
            usort($grupo, static fn(array $a, array $b) => [$a["sube"], $a["baja"]] <=> [$b["sube"], $b["baja"]]);
            $n = count($grupo);
            for ($i = 0; $i < $n; ++$i) {
                for ($j = $i + 1; $j < $n && $grupo[$j]["sube"] < $grupo[$i]["baja"]; ++$j) {
                    $choques[] = [$grupo[$i]["clave"], $grupo[$j]["clave"], "asiento" => $grupo[$i]["asiento"], "salida" => $grupo[$i]["salida"]];
                }
            }
        }

        return $choques;
    }

    /**
     * Ventas que quedarían con boletos de más de una empresa. La factura de
     * una venta la emite la empresa de su salida, así que entre empresas pasan
     * todos los boletos facturables de la venta o ninguno.
     *
     * @param list<array{venta: int, empresa: ?int}> $boletos los facturables de las ventas, ya en su salida final
     *
     * @return list<int>
     */
    public static function ventasPartidas(array $boletos): array
    {
        $empresas = [];
        foreach ($boletos as $b) {
            $empresas[$b["venta"]][(string) $b["empresa"]] = true;
        }

        return array_keys(array_filter($empresas, static fn(array $e) => count($e) > 1));
    }
}
