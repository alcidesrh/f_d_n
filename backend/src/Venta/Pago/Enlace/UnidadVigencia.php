<?php

declare(strict_types=1);

namespace App\Venta\Pago\Enlace;

/** En qué se mide el margen de un enlace de cobro (ADR-077). */
enum UnidadVigencia: string
{
    case MINUTOS = "minutos";
    case HORAS = "horas";
    case DIAS = "dias";
    case MESES = "meses";

    /** «Minutos», «Horas», «Días», «Meses». */
    public function etiqueta(): string
    {
        return match ($this) {
            self::MINUTOS => "Minutos",
            self::HORAS => "Horas",
            self::DIAS => "Días",
            self::MESES => "Meses",
        };
    }

    public function texto(int $cantidad): string
    {
        $uno = $cantidad === 1;

        return sprintf("%d %s", $cantidad, match ($this) {
            self::MINUTOS => $uno ? "minuto" : "minutos",
            self::HORAS => $uno ? "hora" : "horas",
            self::DIAS => $uno ? "día" : "días",
            self::MESES => $uno ? "mes" : "meses",
        });
    }
}
