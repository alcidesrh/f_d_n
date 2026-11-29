<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Venta\Pago\Cybersource\AjustesCybersource;
use App\Venta\Pago\Cybersource\TransaccionesCybersource;
use App\Venta\Pago\Devolucion;
use Money\Money;

/**
 * Elige, como `PasarelaActiva`, según `ConfiguracionCybersource::activo`:
 * Cybersource (real) o las simuladas. Es el servicio que ve `Transacciones`
 * (`config/services.yaml`).
 */
final class TransaccionesActivas implements Transacciones
{
    public function __construct(
        private readonly AjustesCybersource $ajustes,
        private readonly TransaccionesSimuladas $simuladas,
        private readonly TransaccionesCybersource $cybersource,
    ) {}

    public function buscar(BusquedaTransacciones $busqueda): array
    {
        return $this->activas()->buscar($busqueda);
    }

    public function detalle(int $empresaId, string $id): ?TransaccionPasarela
    {
        return $this->activas()->detalle($empresaId, $id);
    }

    public function devolver(int $empresaId, string $id, Money $monto, bool $anularPrimero): Devolucion
    {
        return $this->activas()->devolver($empresaId, $id, $monto, $anularPrimero);
    }

    public function sonSimuladas(): bool
    {
        return $this->activas() === $this->simuladas;
    }

    private function activas(): Transacciones
    {
        return $this->ajustes->actual()->isActivo() ? $this->cybersource : $this->simuladas;
    }
}
