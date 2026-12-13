<?php

declare(strict_types=1);

namespace App\Piloto;

/**
 * Quién entra por dónde (ADR-085). La app del piloto agrega una marca a su
 * User-Agent (`FDN-Piloto/<versión>`, `movil/capacitor.config.ts` con `FDN_APP=piloto`):
 *
 * - un usuario que es piloto solo entra por la app del piloto;
 * - un usuario que no es piloto no entra por la app del piloto.
 *
 * La marca no es un secreto: separa las dos puertas, no reemplaza la
 * contraseña ni las capacidades (`piloto.app` sigue protegiendo cada ruta).
 */
final class ReglasAccesoPiloto
{
    public const MARCA = 'FDN-Piloto/';

    public const SOLO_APP = 'Su usuario es de piloto: entre con la app de pilotos.';
    public const SOLO_PILOTOS = 'La app de pilotos es solo para pilotos: entre desde el sistema web.';

    public static function esAppPiloto(?string $userAgent): bool
    {
        return $userAgent !== null && str_contains($userAgent, self::MARCA);
    }

    /** El motivo del rechazo, o null si puede entrar por esta puerta. */
    public static function rechazo(bool $esPiloto, ?string $userAgent): ?string
    {
        $app = self::esAppPiloto($userAgent);

        return match (true) {
            $esPiloto && !$app => self::SOLO_APP,
            !$esPiloto && $app => self::SOLO_PILOTOS,
            default => null,
        };
    }
}
