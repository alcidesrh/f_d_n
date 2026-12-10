<?php

declare(strict_types=1);

namespace App\GraphQL\Type\Definition;

use ApiPlatform\GraphQl\Type\Definition\TypeInterface;
use App\Attribute\IconName;
use GraphQL\Error\Error;
use GraphQL\Error\SerializationError;
use GraphQL\Language\AST\StringValueNode;
use GraphQL\Type\Definition\ScalarType;
use GraphQL\Utils\Utils;

/**
 * Nombre de un ícono de Material Symbols (Iconify: `garage-door-open`), para
 * las propiedades con `#[IconName]` (ver `AttributeScalarTypeConverter`). Va aparte
 * de `String` para que la introspección diga que el campo es un ícono: el
 * formulario genérico del frontend lo edita con el buscador de íconos.
 */
final class IconNameType extends ScalarType implements TypeInterface
{
    public string $name = 'IconName';

    public ?string $description = 'Nombre de un ícono de Material Symbols, el de Iconify (`garage-door-open`, `storefront-outline`).';

    public function getName(): string
    {
        return $this->name;
    }

    /** Lo guardado se lee tal cual, aunque no tenga el formato (no se cae la lectura por un dato viejo). */
    public function serialize($value): ?string
    {
        if ($value === null || is_string($value)) {
            return $value;
        }

        throw new SerializationError('IconName cannot represent value: ' . Utils::printSafe($value));
    }

    public function parseValue($value): string
    {
        if (!is_string($value)) {
            throw new Error('IconName must be a string');
        }

        return $this->parse($value);
    }

    public function parseLiteral($valueNode, ?array $variables = null): string
    {
        if (!$valueNode instanceof StringValueNode) {
            throw new Error('IconName must be a string');
        }

        return $this->parse($valueNode->value);
    }

    private function parse(string $value): string
    {
        if (!preg_match(IconName::PATRON, $value)) {
            throw new Error('Invalid IconName, expected an Iconify name like garage-door-open');
        }

        return $value;
    }
}
