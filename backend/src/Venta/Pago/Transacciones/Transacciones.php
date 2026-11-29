<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\Devolucion;
use Money\Money;

/**
 * Puerto hacia las transacciones de la pasarela (ADR-075), aparte de
 * `PasarelaPago`, que es solo el cobro. Cada empresa tiene su comercio: la
 * búsqueda y el detalle van contra el de la empresa pedida. La
 * implementación activa la elige `TransaccionesActivas` según
 * `ConfiguracionCybersource`.
 */
interface Transacciones
{
    /**
     * @return array{items: list<TransaccionPasarela>, total: int}
     *
     * @throws VentaRechazada sin comercio o si la pasarela no respondió
     */
    public function buscar(BusquedaTransacciones $busqueda): array;

    /**
     * La transacción con sus relacionadas (anulación, reembolsos). Null si la
     * pasarela todavía no la tiene: el detalle tarda unos minutos en aparecer.
     *
     * @throws VentaRechazada sin comercio o si la pasarela no respondió
     */
    public function detalle(int $empresaId, string $id): ?TransaccionPasarela;

    /**
     * Devuelve parte o todo un cobro (anulación primero, si se pide y es el total).
     *
     * @throws \Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface sin respuesta: no se sabe si se devolvió
     * @throws VentaRechazada                                                       sin comercio
     */
    public function devolver(int $empresaId, string $id, Money $monto, bool $anularPrimero): Devolucion;
}
