<?php

declare(strict_types=1);

namespace App\Entity\Enum;

/**
 * Cómo se devuelve un cobro con tarjeta (ADR-075).
 *
 * - `anulacion`: el cobro completo, antes del cierre del lote diario (el
 *   cargo no llega al estado de cuenta).
 * - `reembolso`: una parte o el total, hasta 180 días después.
 */
enum TipoDevolucion: string
{
    case ANULACION = "anulacion";
    case REEMBOLSO = "reembolso";
}
