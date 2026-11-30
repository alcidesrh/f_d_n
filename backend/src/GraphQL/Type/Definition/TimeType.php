<?php

namespace App\GraphQL\Type\Definition;

use ApiPlatform\GraphQl\Type\Definition\TypeInterface;
use GraphQL\Error\Error;
use GraphQL\Error\SerializationError;
use GraphQL\Language\AST\StringValueNode;
use GraphQL\Type\Definition\ScalarType;
use GraphQL\Utils\Utils;

/**
 * Hora del día `HH:mm` (24 h), para las columnas `TIME` de Doctrine (ver
 * `DateTypeConverter`). Va aparte de `Date` para que la introspección diga
 * que el campo es una hora y para que una fecha no acepte una hora ni al revés.
 */
final class TimeType extends ScalarType implements TypeInterface
{
    public string $name = 'Time';

    public ?string $description = 'Hora del día, `HH:mm` (24 h).';

    public function getName(): string
    {
        return $this->name;
    }

    /**
     * Llega ya normalizada por API Platform como datetime ISO 8601 del día 0
     * (`1970-01-01T14:00:00-06:00`): se toma la hora con el desfase que trae,
     * sin pasarla a otra zona.
     */
    public function serialize($value): ?string
    {
        if ($value === null) {
            return null;
        }
        if ($value instanceof \DateTimeInterface) {
            return $value->format('H:i');
        }
        if (is_string($value)) {
            try {
                return (new \DateTimeImmutable($value))->format('H:i');
            } catch (\Exception) {
            }
        }

        throw new SerializationError('Time cannot represent value: ' . Utils::printSafe($value));
    }

    /**
     * Devuelve la hora como `H:i` validado, no como objeto (igual que `DateType`):
     * el serializador de API Platform la convierte en `DateTime` y Doctrine
     * guarda solo la hora.
     */
    public function parseValue($value): string
    {
        if (!is_string($value)) {
            throw new Error('Time must be string HH:mm');
        }

        return $this->parse($value);
    }

    public function parseLiteral($valueNode, ?array $variables = null): string
    {
        if (!$valueNode instanceof StringValueNode) {
            throw new Error('Time must be string HH:mm');
        }

        return $this->parse($valueNode->value);
    }

    private function parse(string $value): string
    {
        if (!preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $value)) {
            throw new Error('Invalid Time format, expected HH:mm');
        }

        return $value;
    }
}
