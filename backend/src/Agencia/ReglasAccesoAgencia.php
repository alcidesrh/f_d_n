<?php

declare(strict_types=1);

namespace App\Agencia;

/**
 * Quién entra por la app de agencias (ADR-086). La app agrega una marca a su
 * User-Agent (`FDN-Agencia/<versión>`, `movil/capacitor.config.ts` con
 * `FDN_APP=agencia`): con ella solo entran usuarios de una agencia. A
 * diferencia de la de pilotos, la puerta es de un solo sentido: un usuario
 * de agencia sigue pudiendo entrar por el sistema web.
 *
 * La marca no es un secreto: separa las puertas, no reemplaza la contraseña
 * ni las capacidades (`venta.vender` sigue protegiendo la venta).
 */
final class ReglasAccesoAgencia
{
    public const MARCA = 'FDN-Agencia/';

    public const SOLO_AGENCIAS = 'La app de agencias es solo para usuarios de una agencia: entre desde el sistema web.';

    public static function esAppAgencia(?string $userAgent): bool
    {
        return $userAgent !== null && str_contains($userAgent, self::MARCA);
    }

    /** El motivo del rechazo, o null si puede entrar por esta puerta. */
    public static function rechazo(bool $esDeAgencia, ?string $userAgent): ?string
    {
        return !$esDeAgencia && self::esAppAgencia($userAgent) ? self::SOLO_AGENCIAS : null;
    }
}
