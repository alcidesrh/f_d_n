<?php

declare(strict_types=1);

namespace App\Venta;

use App\Entity\Enum\PrecisionHora;

/**
 * Las paradas de una salida como las ve el cliente en la página web
 * (ADR-030): el nombre, el ícono del enclave (nulo si no tiene) y la hora en
 * cada una (nula si no se conoce; `aprox` si es estimada) y en cuál sube y en
 * cuál baja él. Los enclaves de en medio
 * inactivos o sin tarifa con otra parada (con `$conTarifa`) solo dan forma al
 * horario y no aparecen; las puntas de la salida y las del cliente, siempre. Puro.
 */
final class Recorrido
{
    /**
     * @param array<int, array{nombre: string, activo: bool, icono?: ?string}> $enclaves   por id
     * @param list<int>|null                                                 $conTarifa paradas con tarifa hacia o desde otra; null = todas
     *
     * @return array{paradas: list<array{id: int, nombre: ?string, icono: ?string, hora: ?string, aprox: bool}>, sube: int, baja: int} `sube` y `baja`: posiciones en `paradas`
     */
    public static function de(Itinerario $it, Tramo $tramo, array $enclaves, ?array $conTarifa = null): array
    {
        $ultima = count($it->paradas) - 1;
        $paradas = [];
        $sube = 0;
        $baja = 0;
        foreach ($it->paradas as $posicion => $id) {
            $punta = in_array($posicion, [0, $tramo->desde, $tramo->hasta, $ultima], true);
            if (!$punta && (!($enclaves[$id]["activo"] ?? false) || ($conTarifa !== null && !in_array($id, $conTarifa, true)))) {
                continue;
            }
            if ($posicion === $tramo->desde) {
                $sube = count($paradas);
            }
            if ($posicion === $tramo->hasta) {
                $baja = count($paradas);
            }
            $h = $it->hora($id);
            $paradas[] = [
                "id" => $id,
                "nombre" => $enclaves[$id]["nombre"] ?? null,
                "icono" => $enclaves[$id]["icono"] ?? null,
                "hora" => $h !== null && $h["precision"] !== PrecisionHora::DESCONOCIDA ? $h["hora"]->format(DATE_ATOM) : null,
                "aprox" => $h !== null && $h["precision"] === PrecisionHora::ESTIMADA,
            ];
        }

        return ["paradas" => $paradas, "sube" => $sube, "baja" => $baja];
    }
}
