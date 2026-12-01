<?php

declare(strict_types=1);

namespace App\Venta\EnLinea;

use App\Venta\Excepcion\VentaRechazada;
use Money\Currency;
use Money\Money;

/**
 * Quetzales por dólar con los que la página web cobra en dólares (el
 * `dolar_cambio` del legado). La venta y la factura siguen en quetzales: solo
 * el cobro a la tarjeta va en dólares, redondeado al centavo.
 */
final readonly class TasaDolar
{
    public const POR_DEFECTO = "7.0000";
    public const MINIMO = 1;
    public const MAXIMO = 100;

    private function __construct(public string $quetzales) {}

    /** `"7.75"`, `7.75` → `"7.7500"`; entre `MINIMO` y `MAXIMO`, con cuatro decimales. */
    public static function de(string|int|float $quetzales): self
    {
        $texto = is_string($quetzales) ? trim(str_replace(",", ".", $quetzales)) : (string) $quetzales;
        if (!is_numeric($texto)) {
            throw new VentaRechazada("La tasa del dólar debe ser un número.", "tasa_invalida");
        }
        $valor = round((float) $texto, 4);
        if ($valor < self::MINIMO || $valor > self::MAXIMO) {
            throw new VentaRechazada(sprintf("La tasa del dólar debe estar entre Q %d y Q %d.", self::MINIMO, self::MAXIMO), "tasa_invalida");
        }

        return new self(number_format($valor, 4, ".", ""));
    }

    /** La moneda en que el cliente pidió pagar: `USD` o, si no, quetzales. */
    public static function moneda(mixed $moneda): string
    {
        return is_string($moneda) && strtoupper(trim($moneda)) === "USD" ? "USD" : "GTQ";
    }

    /** Un monto en quetzales, en dólares (al centavo, la mitad hacia arriba). */
    public function aDolares(Money $quetzales): Money
    {
        if ($quetzales->getCurrency()->getCode() !== "GTQ") {
            throw new \InvalidArgumentException("Solo se convierten quetzales.");
        }

        return new Money($quetzales->divide($this->quetzales, Money::ROUND_HALF_UP)->getAmount(), new Currency("USD"));
    }

    /**
     * Un monto en quetzales en la moneda del cobro: tal cual en quetzales, o
     * en dólares con la tasa.
     */
    public function enMoneda(Money $quetzales, string $moneda): Money
    {
        return $moneda === "USD" ? $this->aDolares($quetzales) : $quetzales;
    }
}
