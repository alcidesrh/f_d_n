<?php

declare(strict_types=1);

namespace App\Salida\Traslado;

use App\Salida\SalidaRechazada;

/**
 * Pedido de traslado (`POST /api/gestion-salidas/{id}/traslado`): o un bus
 * nuevo para la salida (cambio de bus) o otra salida a la que se pasan
 * pasajeros, y dónde queda cada boleto que cambia de lugar: salida y asiento
 * (un mismo bus puede hacer las dos salidas en días distintos). En el cambio
 * de bus la salida es siempre la misma y puede omitirse.
 */
final readonly class SolicitudTraslado
{
    public const MAX_MOVIMIENTOS = 200;

    /**
     * @param array<int, array{asiento: int, salida: ?int}> $movimientos lugar final por boleto
     */
    public function __construct(
        public ?int $busId,
        public ?int $salidaId,
        public array $movimientos,
    ) {}

    public function esCambioDeBus(): bool
    {
        return $this->busId !== null;
    }

    /**
     * `{ bus?: int, salida?: int, movimientos: [{ boleto: int, asiento: int, salida?: int }] }`
     *
     * @param array<string, mixed> $datos
     *
     * @throws SalidaRechazada
     */
    public static function desdeArray(array $datos): self
    {
        $id = static fn(mixed $v): ?int => is_int($v) && $v > 0 ? $v : (is_string($v) && ctype_digit($v) && (int) $v > 0 ? (int) $v : null);
        $bus = $id($datos["bus"] ?? null);
        $salida = $id($datos["salida"] ?? null);
        if (($bus === null) === ($salida === null)) {
            throw new SalidaRechazada("Indique el bus nuevo o la salida a la que se pasan los pasajeros (uno de los dos).", "destino");
        }
        $lista = $datos["movimientos"] ?? [];
        if (!is_array($lista) || count($lista) > self::MAX_MOVIMIENTOS) {
            throw new SalidaRechazada("Los movimientos no son válidos.", "movimientos");
        }
        $movimientos = [];
        foreach ($lista as $m) {
            $boleto = $id(is_array($m) ? ($m["boleto"] ?? null) : null);
            $asiento = $id(is_array($m) ? ($m["asiento"] ?? null) : null);
            if ($boleto === null || $asiento === null || isset($movimientos[$boleto])) {
                throw new SalidaRechazada("Cada movimiento lleva un boleto (sin repetir) y su asiento.", "movimientos");
            }
            $movimientos[$boleto] = ["asiento" => $asiento, "salida" => $id($m["salida"] ?? null)];
        }

        return new self($bus, $salida, $movimientos);
    }
}
