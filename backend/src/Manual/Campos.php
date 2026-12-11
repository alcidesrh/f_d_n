<?php

declare(strict_types=1);

namespace App\Manual;

use App\Entity\Enum\TipoEntradaManual;

/**
 * Lectura y validación de los datos de una entrada del manual (puro):
 * título, ícono, resumen, tipo y visibilidad.
 */
final class Campos
{
    public static function titulo(array $datos): string
    {
        $titulo = self::linea($datos["titulo"] ?? null);
        if ($titulo === "") {
            throw new ManualRechazado("Falta el título.", "titulo_requerido");
        }
        if (mb_strlen($titulo) > 120) {
            throw new ManualRechazado("El título no puede pasar de 120 caracteres.", "titulo_largo");
        }

        return $titulo;
    }

    /** Nombre de Material Symbols (`point-of-sale`) o null: el del tipo. */
    public static function icono(array $datos): ?string
    {
        $icono = $datos["icono"] ?? null;
        if ($icono === null || $icono === "") {
            return null;
        }
        if (!is_string($icono) || !preg_match('/^[a-z0-9]+(-[a-z0-9]+)*$/', $icono) || strlen($icono) > 80) {
            throw new ManualRechazado("El ícono no es válido.", "icono_invalido");
        }

        return $icono;
    }

    public static function resumen(array $datos): ?string
    {
        $resumen = self::linea($datos["resumen"] ?? null);
        if (mb_strlen($resumen) > 300) {
            throw new ManualRechazado("El resumen no puede pasar de 300 caracteres.", "resumen_largo");
        }

        return $resumen === "" ? null : $resumen;
    }

    public static function tipo(array $datos): TipoEntradaManual
    {
        return TipoEntradaManual::tryFrom(is_string($datos["tipo"] ?? null) ? $datos["tipo"] : "")
            ?? throw new ManualRechazado("Elija si es un tema o un tutorial.", "tipo_invalido");
    }

    public static function booleano(array $datos, string $campo, bool $porDefecto): bool
    {
        return array_key_exists($campo, $datos) ? (bool) $datos[$campo] : $porDefecto;
    }

    /** Id positivo o null (`padre` vacío: en la raíz). */
    public static function id(mixed $valor): ?int
    {
        if ($valor === null || $valor === "") {
            return null;
        }
        if (is_int($valor) && $valor > 0) {
            return $valor;
        }
        if (is_string($valor) && ctype_digit($valor) && strlen($valor) <= 9 && (int) $valor > 0) {
            return (int) $valor;
        }

        throw new ManualRechazado("Identificador no válido.", "id_invalido");
    }

    /** Una línea: espacios seguidos (y saltos) en uno, sin bordes. */
    public static function linea(mixed $valor): string
    {
        return is_string($valor) ? trim(preg_replace('/\s+/u', " ", $valor) ?? "") : "";
    }
}
