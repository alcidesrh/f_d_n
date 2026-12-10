<?php

declare(strict_types=1);

namespace App\GraphQL\Type\Definition;

use ApiPlatform\GraphQl\Type\Definition\TypeInterface;
use App\Attribute\Color;
use GraphQL\Error\Error;
use GraphQL\Error\SerializationError;
use GraphQL\Language\AST\StringValueNode;
use GraphQL\Type\Definition\ScalarType;
use GraphQL\Utils\Utils;

/**
 * Rampa de la paleta del frontend (`blue`, `emerald`…), para las propiedades
 * con `#[Color]` (ver `AttributeScalarTypeConverter`). Va aparte de `String`
 * para que la introspección diga que el campo es un color: el formulario
 * genérico del frontend lo edita con el selector de colores.
 */
final class ColorType extends ScalarType implements TypeInterface
{
    public string $name = 'Color';

    public ?string $description = 'Rampa de la paleta (`blue`, `emerald`…): sigue sola al modo claro u oscuro.';

    public function getName(): string
    {
        return $this->name;
    }

    /** Lo guardado se lee tal cual, aunque ya no esté en la paleta (no se cae la lectura por un dato viejo). */
    public function serialize($value): ?string
    {
        if ($value === null || is_string($value)) {
            return $value;
        }

        throw new SerializationError('Color cannot represent value: ' . Utils::printSafe($value));
    }

    public function parseValue($value): string
    {
        if (!is_string($value)) {
            throw new Error('Color must be a string');
        }

        return $this->parse($value);
    }

    public function parseLiteral($valueNode, ?array $variables = null): string
    {
        if (!$valueNode instanceof StringValueNode) {
            throw new Error('Color must be a string');
        }

        return $this->parse($valueNode->value);
    }

    private function parse(string $value): string
    {
        if (!in_array($value, Color::RAMPAS, true)) {
            throw new Error('Invalid Color, expected a palette ramp: ' . implode(', ', Color::RAMPAS));
        }

        return $value;
    }
}
