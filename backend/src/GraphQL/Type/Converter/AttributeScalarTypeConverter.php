<?php

declare(strict_types=1);

namespace App\GraphQL\Type\Converter;

use ApiPlatform\GraphQl\Type\TypeConverterInterface;
use ApiPlatform\GraphQl\Type\TypesContainerInterface;
use ApiPlatform\Metadata\GraphQl\Operation;
use App\Attribute\Color;
use App\Attribute\IconName;
use GraphQL\Type\Definition\Type as GraphQLType;
use Symfony\Component\TypeInfo\Type;

/**
 * Las propiedades con un atributo de `ESCALARES` (`#[IconName]`, `#[Color]`)
 * van como su escalar, en la lectura y en los inputs de las mutaciones; lo
 * demás, como diga el convertidor decorado (`DateTypeConverter` y el de API
 * Platform).
 */
final class AttributeScalarTypeConverter implements TypeConverterInterface
{
    /** Atributo de la propiedad → escalar GraphQL con que se publica (registrado con `api_platform.graphql.type`). */
    private const ESCALARES = [
        IconName::class => 'IconName',
        Color::class => 'Color',
    ];

    public function __construct(
        private TypeConverterInterface $decorated,
        private TypesContainerInterface $types,
    ) {}

    public function convertPhpType(
        Type $type,
        bool $input,
        Operation $rootOperation,
        string $resourceClass,
        string $rootResource,
        ?string $property,
        int $depth,
    ): GraphQLType|string|null {
        $escalar = $property !== null ? self::escalar($rootResource, $property) : null;
        if ($escalar !== null) {
            return $this->types->get($escalar);
        }

        return $this->decorated->convertPhpType($type, $input, $rootOperation, $resourceClass, $rootResource, $property, $depth);
    }

    // La interfaz lo exige; API Platform 4 usa `convertPhpType`.
    public function convertType(
        \Symfony\Component\PropertyInfo\Type $type,
        bool $input,
        Operation $rootOperation,
        string $resourceClass,
        string $rootResource,
        ?string $property,
        int $depth,
    ): GraphQLType|string|null {
        $escalar = $property !== null ? self::escalar($rootResource, $property) : null;
        if ($escalar !== null) {
            return $this->types->get($escalar);
        }

        return $this->decorated->convertType($type, $input, $rootOperation, $resourceClass, $rootResource, $property, $depth);
    }

    public function resolveType(string $type): ?GraphQLType
    {
        return $this->decorated->resolveType($type);
    }

    /** El escalar del atributo que lleva la propiedad en la clase que la declara (`Estacion` hereda la de `Enclave`, privada). */
    private static function escalar(string $clase, string $propiedad): ?string
    {
        if (!class_exists($clase)) {
            return null;
        }
        for ($c = new \ReflectionClass($clase); $c !== false; $c = $c->getParentClass()) {
            if (!$c->hasProperty($propiedad)) {
                continue;
            }
            $declarada = $c->getProperty($propiedad);
            foreach (self::ESCALARES as $atributo => $escalar) {
                if ($declarada->getAttributes($atributo) !== []) {
                    return $escalar;
                }
            }

            return null;
        }

        return null;
    }
}
