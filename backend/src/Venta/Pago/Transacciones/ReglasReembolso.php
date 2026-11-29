<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Entity\Enum\EstadoPagoWeb;
use App\Venta\Boleto\DatosBoleto;
use Money\Money;

/**
 * Cuánto se puede devolver de un cobro (puro, ADR-075).
 *
 * - Cobrado sin venta (`reembolso_pendiente`): todo, menos lo ya devuelto.
 * - Compra completada: lo cobrado por sus boletos anulados (su factura ya se
 *   anuló con ellos, así que no hace falta nota de crédito), sin pasar de lo
 *   cobrado, menos lo ya devuelto de la compra; y de este cobro, no más de su
 *   monto menos lo devuelto de él.
 * - Cualquier otro: nada.
 */
final class ReglasReembolso
{
    /**
     * @param Money $monto          lo que se cobró en esta transacción
     * @param Money $devueltoCobro  lo ya devuelto de esta transacción (aprobado, enviado o incierto)
     * @param Money $cobrado        lo cobrado de toda la compra (el pago y sus modificaciones)
     * @param Money $anulado        lo que costaron sus boletos anulados (con recargo)
     * @param Money $devueltoCompra lo ya devuelto de toda la compra
     *
     * @return array{monto: Money, motivo: string}
     */
    public static function tope(EstadoPagoWeb $estado, Money $monto, Money $devueltoCobro, Money $cobrado, Money $anulado, Money $devueltoCompra): array
    {
        $cero = new Money(0, $monto->getCurrency());

        return match ($estado) {
            EstadoPagoWeb::REEMBOLSO_PENDIENTE => self::resultado(
                Money::max($cero, $monto->subtract($devueltoCobro)),
                $devueltoCobro->isZero()
                    ? "Se cobró sin registrar la venta: se devuelve todo lo cobrado."
                    : sprintf("Se cobró sin registrar la venta: queda %s de %s.", self::texto(Money::max($cero, $monto->subtract($devueltoCobro))), self::texto($monto)),
            ),
            EstadoPagoWeb::COMPLETADO => self::deCompra($cero, $monto, $devueltoCobro, $cobrado, $anulado, $devueltoCompra),
            EstadoPagoWeb::REEMBOLSADO => self::resultado($cero, "Ya se devolvió todo: la venta no se pudo registrar."),
            default => self::resultado($cero, "Este cobro no quedó aprobado: no hay nada que devolver."),
        };
    }

    /** Si se puede intentar la anulación: solo por el total y si nada se ha devuelto. */
    public static function anularPrimero(Money $pedido, Money $monto, Money $devueltoCobro): bool
    {
        return $devueltoCobro->isZero() && $pedido->equals($monto);
    }

    /** @return array{monto: Money, motivo: string} */
    private static function deCompra(Money $cero, Money $monto, Money $devueltoCobro, Money $cobrado, Money $anulado, Money $devueltoCompra): array
    {
        if ($anulado->isZero()) {
            return self::resultado($cero, "La compra no tiene boletos anulados. Anule primero los boletos que se devuelven: su factura se anula con ellos.");
        }
        $porAnulados = Money::max($cero, Money::min($anulado, $cobrado)->subtract($devueltoCompra));
        $tope = Money::max($cero, Money::min($porAnulados, $monto->subtract($devueltoCobro)));
        if ($tope->isZero()) {
            return self::resultado($cero, sprintf("Ya se devolvió lo cobrado por los boletos anulados (%s).", self::texto(Money::min($anulado, $cobrado))));
        }

        return self::resultado($tope, $devueltoCompra->isZero()
            ? sprintf("Lo cobrado por los boletos anulados: %s.", self::texto(Money::min($anulado, $cobrado)))
            : sprintf("Lo cobrado por los boletos anulados (%s) menos lo ya devuelto (%s).", self::texto(Money::min($anulado, $cobrado)), self::texto($devueltoCompra)));
    }

    /** @return array{monto: Money, motivo: string} */
    private static function resultado(Money $monto, string $motivo): array
    {
        return ["monto" => $monto, "motivo" => $motivo];
    }

    private static function texto(Money $m): string
    {
        return (string) (DatosBoleto::importe($m)["texto"] ?? "");
    }
}
