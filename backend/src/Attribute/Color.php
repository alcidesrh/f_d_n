<?php

declare(strict_types=1);

namespace App\Attribute;

/**
 * La propiedad guarda un color: el nombre de una rampa de la paleta del
 * frontend (`blue`, `emerald`…, `styles/tema/paleta.css`), que sigue sola al
 * modo claro u oscuro. Se publica con el escalar GraphQL `Color`
 * (`AttributeScalarTypeConverter`), y por eso el formulario genérico la edita
 * con el selector de colores.
 */
#[\Attribute(\Attribute::TARGET_PROPERTY)]
final class Color
{
    /** Las rampas que se pueden elegir; espejo en `frontend/src/core/color/rampas.ts`, con su nombre. */
    public const RAMPAS = ["blue", "sky", "cyan", "teal", "emerald", "green", "lime", "yellow", "amber", "orange", "red", "rose", "pink", "fuchsia", "purple", "violet", "indigo", "slate", "stone"];
}
