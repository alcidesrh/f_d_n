<?php

declare(strict_types=1);

namespace App\Tests\GraphQL;

use GraphQL\Type\Definition\InputObjectType;
use GraphQL\Type\Definition\ObjectType;
use GraphQL\Type\Definition\Type;
use GraphQL\Type\Schema;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/**
 * El schema GraphQL con `AttributeScalarTypeConverter`: las propiedades con
 * `#[IconName]` salen como `IconName` y las con `#[Color]` como `Color`,
 * también en las subclases (`Estacion`) y en los inputs de las mutaciones; el
 * resto de los textos sigue como `String`.
 */
final class AttributeScalarTypeConverterTest extends KernelTestCase
{
    /** Sin guardarlo entre tests: los campos se arman al pedirlos, con los tipos del kernel que lo creó. */
    private static function schema(): Schema
    {
        if (!self::$booted) {
            self::bootKernel();
        }

        return self::getContainer()->get('api_platform.graphql.schema_builder')->getSchema();
    }

    private static function tipoDe(string $tipo, string $campo): string
    {
        $type = self::schema()->getType($tipo);
        self::assertTrue($type instanceof ObjectType || $type instanceof InputObjectType, "No existe el tipo $tipo");

        return Type::getNamedType($type->getField($campo)->getType())->name();
    }

    public function testElIconoDelEnclaveEsIconName(): void
    {
        foreach (['Enclave', 'createEnclaveInput', 'updateEnclaveInput', 'Estacion', 'createEstacionInput', 'updateEstacionInput'] as $tipo) {
            $this->assertSame('IconName', self::tipoDe($tipo, 'icon'), "$tipo.icon");
        }
    }

    public function testElColorDeLaEmpresaEsColor(): void
    {
        foreach (['Empresa', 'createEmpresaInput', 'updateEmpresaInput'] as $tipo) {
            $this->assertSame('Color', self::tipoDe($tipo, 'color'), "$tipo.color");
        }
    }

    public function testLosDemasTextosSiguenSiendoString(): void
    {
        $this->assertSame('String', self::tipoDe('Enclave', 'nombre'));
        $this->assertSame('String', self::tipoDe('Empresa', 'nombre'));
        $this->assertSame('String', self::tipoDe('Icon', 'icon'), 'el nombre del registro Icon no cambia de tipo');
    }
}
