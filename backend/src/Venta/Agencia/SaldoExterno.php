<?php

declare(strict_types=1);

namespace App\Venta\Agencia;

use App\Venta\Excepcion\VentaRechazada;

/**
 * El libro que manda sobre el saldo de las agencias cuando no es el de aquí
 * (ADR-087: el del legado, mientras la sincronización está encendida).
 * `SaldoAgencia` iguala el de aquí con él antes de moverlo, y no acredita ni
 * ajusta lo que él lleva.
 */
interface SaldoExterno
{
    /**
     * El saldo en centavos de las agencias que lleva ese libro (vacío si
     * manda el de aquí).
     *
     * @param list<int> $agencias
     *
     * @return array<int, int> agencia → saldo
     *
     * @throws VentaRechazada si no responde
     */
    public function saldos(array $agencias): array;
}
