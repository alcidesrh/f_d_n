<?php

declare(strict_types=1);

namespace App\Sincronizacion\Nuevo;

/**
 * De qué bolsa de la agencia en el legado sale cada voucher (ADR-087). Allá
 * la agencia tiene saldo y bonificación por separado, y cada voucher sale
 * entero de una de las dos (`boleto_voucher_agencia.bono`). Aquí no se
 * elige: primero el saldo y, si no alcanza, la bonificación; los importes
 * más grandes primero, para que quepan los más posibles. Puro.
 */
final class CobroAgencia
{
    /**
     * @param list<int> $importes centavos, en el orden de los boletos
     *
     * @return list<bool>|null por boleto, si sale de la bonificación; null si no alcanza
     */
    public static function repartir(int $saldo, int $bono, array $importes): ?array
    {
        $orden = array_keys($importes);
        usort($orden, static fn(int $a, int $b) => ($importes[$b] <=> $importes[$a]) ?: ($a <=> $b));
        $deBono = array_fill(0, count($importes), false);
        foreach ($orden as $i) {
            $importe = $importes[$i];
            if ($importe <= 0) {
                continue;
            }
            if ($saldo >= $importe) {
                $saldo -= $importe;
            } elseif ($bono >= $importe) {
                $bono -= $importe;
                $deBono[$i] = true;
            } else {
                return null;
            }
        }

        return $deBono;
    }
}
