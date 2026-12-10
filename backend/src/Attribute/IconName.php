<?php

declare(strict_types=1);

namespace App\Attribute;

/**
 * La propiedad guarda el nombre de un ícono de Material Symbols, el de Iconify
 * (`garage-door-open`, `storefront-outline`): el mismo que elige el buscador
 * de íconos del frontend y que dibuja `<icon name>`. Se publica con el escalar
 * GraphQL `IconName` (`AttributeScalarTypeConverter`), y por eso el formulario
 * genérico la edita con ese buscador.
 */
#[\Attribute(\Attribute::TARGET_PROPERTY)]
final class IconName
{
    /** Minúsculas y dígitos separados por guiones, como los nombres de Iconify. */
    public const PATRON = '/^[a-z0-9]+(?:-[a-z0-9]+)*$/';
}
