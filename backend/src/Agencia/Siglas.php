<?php

declare(strict_types=1);

namespace App\Agencia;

/**
 * Cómo se nombra un enclave en la app de agencias (ADR-086): su sigla
 * (`Enclave.alias`, GUA, FLO) o, si no tiene, las tres primeras letras de su
 * nombre en mayúsculas.
 */
final class Siglas
{
    public static function de(?string $alias, ?string $nombre): string
    {
        $alias = trim((string) $alias);
        if ($alias !== '') {
            return mb_strtoupper($alias);
        }
        $nombre = trim((string) $nombre);

        return $nombre === '' ? '?' : mb_strtoupper(mb_substr($nombre, 0, 3));
    }

    public static function par(?string $aliasOrigen, ?string $nombreOrigen, ?string $aliasDestino, ?string $nombreDestino): string
    {
        return self::de($aliasOrigen, $nombreOrigen) . ' → ' . self::de($aliasDestino, $nombreDestino);
    }
}
