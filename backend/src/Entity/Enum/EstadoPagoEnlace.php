<?php

declare(strict_types=1);

namespace App\Entity\Enum;

/** Situación de un intento de pagar un enlace de cobro (ADR-077). */
enum EstadoPagoEnlace: string
{
    /** Esperando un paso del navegador: datos del dispositivo o desafío 3-D Secure. */
    case AUTENTICACION = "autenticacion";
    /** Cobrado: el enlace quedó pagado con este intento. */
    case APROBADO = "aprobado";
    case RECHAZADO = "rechazado";
    /** Cobrado cuando otro intento ya había pagado el enlace: se devolvió el dinero. */
    case REEMBOLSADO = "reembolsado";
    /** Igual, pero la pasarela no aceptó la devolución: devolverlo a mano. */
    case REEMBOLSO_PENDIENTE = "reembolso_pendiente";
}
