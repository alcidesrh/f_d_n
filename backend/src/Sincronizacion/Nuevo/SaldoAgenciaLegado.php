<?php

declare(strict_types=1);

namespace App\Sincronizacion\Nuevo;

use App\Sincronizacion\Interruptor;
use App\Sincronizacion\Legado\ConexionLegado;
use App\Venta\Agencia\SaldoExterno;
use App\Venta\Excepcion\VentaRechazada;
use Psr\Log\LoggerInterface;

/**
 * El saldo de las agencias lo lleva el legado mientras la sincronización
 * está encendida y esta instancia escribe allá (ADR-087): ahí depositan,
 * venden y se les acredita. Es el saldo más la bonificación de su
 * `estacion` (una agencia es una estación de tipo 4), como el saldo único
 * de aquí (ADR-034); uno negativo se ve como cero.
 */
final class SaldoAgenciaLegado implements SaldoExterno
{
    public function __construct(
        private readonly Interruptor $interruptor,
        private readonly ConexionLegado $legado,
        private readonly LoggerInterface $logger,
    ) {}

    public function saldos(array $agencias): array
    {
        if ($agencias === [] || $this->interruptor->soloTraer() || !$this->interruptor->activo()) {
            return [];
        }
        $ids = implode(",", array_map("intval", $agencias));
        try {
            $filas = $this->legado->filas(
                "SELECT id, agencia_saldo, agencia_bonificacion FROM estacion WHERE id IN ({$ids}) AND tipoEstacion_id = :tipo",
                ["tipo" => Traduccion::ESTACION_AGENCIA],
            );
        } catch (\Throwable $e) {
            $this->logger->error("Sincronización: no se leyó el saldo de las agencias en el legado: {error}", ["error" => $e->getMessage(), "exception" => $e]);
            $this->legado->cerrar();

            throw new VentaRechazada(
                "No se pudo consultar el saldo de la agencia en el sistema anterior. Intente de nuevo en un momento.",
                "sincronizacion_legado",
                503,
                [],
                $e,
            );
        }
        $saldos = [];
        foreach ($filas as $f) {
            $saldos[(int) $f["id"]] = max(0, Traduccion::centavos($f["agencia_saldo"]) + Traduccion::centavos($f["agencia_bonificacion"]));
        }

        return $saldos;
    }
}
