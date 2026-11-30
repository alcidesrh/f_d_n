<?php

declare(strict_types=1);

namespace App\Tests\GraphQL;

use GraphQL\Type\Definition\InputObjectType;
use GraphQL\Type\Definition\ObjectType;
use GraphQL\Type\Definition\Type;
use GraphQL\Type\Schema;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/**
 * El schema GraphQL que arma API Platform con `DateTypeConverter`: las columnas
 * `TIME` salen como `Time` y las de fecha siguen como `Date`, en la lectura y
 * en los inputs de las mutaciones.
 */
final class DateTypeConverterTest extends KernelTestCase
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

    public function testLasHorasDeLaTarifaSonTime(): void
    {
        foreach (['BoletoTarifa', 'createBoletoTarifaInput', 'updateBoletoTarifaInput'] as $tipo) {
            $this->assertSame('Time', self::tipoDe($tipo, 'horaDesde'), "$tipo.horaDesde");
            $this->assertSame('Time', self::tipoDe($tipo, 'horaHasta'), "$tipo.horaHasta");
        }
    }

    public function testLasFechasSiguenSiendoDate(): void
    {
        $this->assertSame('Date', self::tipoDe('BoletoTarifa', 'vigenteDesde'));
        $this->assertSame('Date', self::tipoDe('updateBoletoTarifaInput', 'vigenteDesde'));
        $this->assertSame('Date', self::tipoDe('updateTarifaEncomiendaPesoInput', 'vigenteDesde'));
    }

    public function testLoDemasNoCambia(): void
    {
        $this->assertSame('String', self::tipoDe('BoletoTarifa', 'nombre'));
    }
}
