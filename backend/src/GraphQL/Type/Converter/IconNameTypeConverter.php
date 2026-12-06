<?php

declare(strict_types=1);

namespace App\GraphQL\Type\Converter;

use ApiPlatform\GraphQl\Type\TypeConverterInterface;
use ApiPlatform\GraphQl\Type\TypesContainerInterface;
use ApiPlatform\Metadata\GraphQl\Operation;
use App\Attribute\IconName;
use GraphQL\Type\Definition\Type as GraphQLType;
use Symfony\Component\TypeInfo\Type;

/**
 * Las propiedades con `#[IconName]` van como el escalar `IconName`, en la
 * lectura y en los inputs de las mutaciones; lo demás, como diga el
 * convertidor decorado (`DateTypeConverter` y el de API Platform).
 */
final class IconNameTypeConverter implements TypeConverterInterface
{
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
        if ($property !== null && self::esIcono($rootResource, $property)) {
            return $this->types->get('IconName');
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
        if ($property !== null && self::esIcono($rootResource, $property)) {
            return $this->types->get('IconName');
        }

        return $this->decorated->convertType($type, $input, $rootOperation, $resourceClass, $rootResource, $property, $depth);
    }

    public function resolveType(string $type): ?GraphQLType
    {
        return $this->decorated->resolveType($type);
    }

    /** La propiedad lleva `#[IconName]` en la clase que la declara (`Estacion` hereda la de `Enclave`, privada). */
    private static function esIcono(string $clase, string $propiedad): bool
    {
        if (!class_exists($clase)) {
            return false;
        }
        for ($c = new \ReflectionClass($clase); $c !== false; $c = $c->getParentClass()) {
            if ($c->hasProperty($propiedad)) {
                return $c->getProperty($propiedad)->getAttributes(IconName::class) !== [];
            }
        }

        return false;
    }
}
