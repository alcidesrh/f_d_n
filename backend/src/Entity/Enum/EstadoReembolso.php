<?php

declare(strict_types=1);

namespace App\Entity\Enum;

/**
 * Situación de un intento de devolver un cobro (`ReembolsoPago`, ADR-075).
 *
 * - `enviado`: se escribió antes de llamar a la pasarela y aún no hay respuesta.
 * - `aprobado` / `rechazado`: lo que respondió la pasarela.
 * - `incierto`: sin respuesta; no se sabe si el dinero salió. Pasa a
 *   aprobado si la pasarela la muestra entre las relacionadas del cobro, o a
 *   rechazado si alguien la marca como «no salió» (`DevolucionIncierta`).
 *
 * Enviado, aprobado e incierto cuentan como ya devuelto en el tope.
 */
enum EstadoReembolso: string
{
    case ENVIADO = "enviado";
    case APROBADO = "aprobado";
    case RECHAZADO = "rechazado";
    case INCIERTO = "incierto";

    public function cuenta(): bool
    {
        return $this !== self::RECHAZADO;
    }
}
