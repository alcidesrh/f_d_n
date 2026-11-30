<?php

declare(strict_types=1);

namespace App\Venta\Pago\Enlace;

use App\Venta\Excepcion\VentaRechazada;
use Money\Money;

/**
 * Lo que escribe quien paga un enlace de cobro (ADR-077), aparte de la
 * tarjeta y su dirección: cuánto, por qué y quién paga.
 */
final readonly class SolicitudCobro
{
    /** Q 1.00 a Q 999,999.99. */
    public const MINIMO = 100;
    public const MAXIMO = 99_999_999;

    private function __construct(
        public Money $monto,
        public string $concepto,
        public string $nombre,
        public ?string $apellido,
        public string $correo,
        public ?string $telefono,
    ) {}

    /**
     * `{ monto: "125.50", concepto, nombre, apellido, correo, telefono }`.
     *
     * @param array<string, mixed> $datos
     *
     * @throws VentaRechazada
     */
    public static function desdeArray(array $datos): self
    {
        $texto = static fn(string $campo, int $max) => ($v = trim((string) ($datos[$campo] ?? ""))) !== "" ? mb_substr($v, 0, $max) : null;

        $monto = is_scalar($datos["monto"] ?? null) ? str_replace(",", "", trim((string) $datos["monto"])) : "";
        if (!preg_match('/^\d{1,6}(\.\d{1,2})?$/', $monto)) {
            throw new VentaRechazada("Indique el monto en quetzales, por ejemplo 125.50.", "cobro_monto");
        }
        [$enteros, $decimales] = explode(".", $monto . ".");
        $centavos = (int) $enteros * 100 + (int) str_pad(substr($decimales, 0, 2), 2, "0");
        if ($centavos < self::MINIMO || $centavos > self::MAXIMO) {
            throw new VentaRechazada("El monto va de Q 1.00 a Q 999,999.99.", "cobro_monto");
        }
        $concepto = $texto("concepto", 120) ?? throw new VentaRechazada("Indique qué está pagando.", "cobro_concepto");
        $nombre = $texto("nombre", 100) ?? throw new VentaRechazada("Indique su nombre.", "cobro_nombre");
        $correo = $texto("correo", 180);
        if ($correo === null || filter_var($correo, FILTER_VALIDATE_EMAIL) === false) {
            throw new VentaRechazada("Indique un correo válido.", "cobro_correo");
        }

        return new self(Money::GTQ($centavos), $concepto, $nombre, $texto("apellido", 100), mb_strtolower($correo), $texto("telefono", 30));
    }
}
