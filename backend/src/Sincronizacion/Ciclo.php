<?php

declare(strict_types=1);

namespace App\Sincronizacion;

use App\Sincronizacion\Legado\ApartadosLegado;
use App\Sincronizacion\Legado\ImportadorLegado;
use App\Sincronizacion\Legado\Instancias;
use App\Sincronizacion\Nuevo\ClientesLocales;
use App\Sincronizacion\Nuevo\ExportadorCambios;
use App\Venta\Agencia\SaldoAgencia;
use Doctrine\DBAL\Connection;

/**
 * Una vuelta de la sincronización (ADR-042): trae lo que cambió en el legado,
 * lleva lo que quedó pendiente de aquí, iguala el saldo de las agencias con
 * el de allá (ADR-087) y limpia. Lo corre cada minuto la
 * tarea `sincronizar_legado` del programador (ADR-044); `app:sincronizar`, una
 * vez a mano. Con el interruptor apagado no hace nada.
 *
 * Antes de nada, esta instancia tiene que poder sincronizar (ADR-084: nombre,
 * versión del esquema, principal o dada de alta) y deja su latido. La
 * principal, además, da de baja a las instancias que no laten.
 */
class Ciclo
{
    public function __construct(
        private readonly Interruptor $interruptor,
        private readonly ClientesLocales $locales,
        private readonly ImportadorLegado $importador,
        private readonly ExportadorCambios $exportador,
        private readonly ApartadosLegado $apartados,
        private readonly Instancias $instancias,
        private readonly Connection $db,
        private readonly SaldoAgencia $saldos,
    ) {}

    /** @return array<string, mixed>|null el resumen, o null si está apagada */
    public function correr(): ?array
    {
        if (!$this->interruptor->activo()) {
            return null;
        }
        $resumen = [];
        $error = null;
        try {
            $this->instancias->exigir();
            $this->instancias->latido();
            $this->locales->realinear();
            $resumen["legado"] = $this->importador->procesar();
            $resumen["nuevo"] = $this->exportador->procesar();
            $resumen["saldosAgencia"] = $this->saldos->igualar();
            $this->apartados->limpiar();
            if ($this->instancias->esPrincipal() && array_sum($purga = $this->instancias->purgar()) > 0) {
                $resumen["instancias"] = $purga;
            }
            $this->db->executeStatement("DELETE FROM sync_cambio WHERE procesado_en < NOW() - INTERVAL '7 days'");
        } catch (\Throwable $e) {
            $error = $e->getMessage();
            $this->importador->soltarConexiones();

            throw $e;
        } finally {
            $this->interruptor->anotarCiclo($resumen, $error);
        }

        return $resumen;
    }
}
