<?php

declare(strict_types=1);

namespace App\Tests\GraphQL;

use App\GraphQL\Type\Definition\IconNameType;
use GraphQL\Error\Error;
use GraphQL\Error\SerializationError;
use GraphQL\Language\AST\IntValueNode;
use GraphQL\Language\AST\StringValueNode;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** El escalar `IconName`: nombres de Iconify de entrada; lo guardado, tal cual de salida. */
final class IconNameTypeTest extends TestCase
{
    public function testAceptaNombresDeIconify(): void
    {
        $icono = new IconNameType();

        $this->assertSame('garage-door-open', $icono->parseValue('garage-door-open'));
        $this->assertSame('storefront-outline', $icono->parseValue('storefront-outline'));
        $this->assertSame('123', $icono->parseValue('123'));
        $this->assertSame('3d-rotation', $icono->parseLiteral(new StringValueNode(['value' => '3d-rotation'])));
    }

    /** @return iterable<string, array{mixed}> */
    public static function noSonNombres(): iterable
    {
        yield 'guion bajo (el de la fuente)' => ['garage_door_open'];
        yield 'mayúsculas' => ['Home'];
        yield 'con prefijo' => ['material-symbols:home'];
        yield 'espacio' => ['home outline'];
        yield 'guion al final' => ['home-'];
        yield 'guiones seguidos' => ['home--outline'];
        yield 'etiqueta' => ['<svg/>'];
        yield 'vacío' => [''];
        yield 'número' => [123];
    }

    #[DataProvider('noSonNombres')]
    public function testRechazaLoQueNoEsUnNombre(mixed $valor): void
    {
        $this->expectException(Error::class);
        (new IconNameType())->parseValue($valor);
    }

    public function testRechazaUnLiteralQueNoEsTexto(): void
    {
        $this->expectException(Error::class);
        (new IconNameType())->parseLiteral(new IntValueNode(['value' => '1']));
    }

    public function testLeeLoGuardadoTalCual(): void
    {
        $icono = new IconNameType();

        $this->assertSame('garage-door-open', $icono->serialize('garage-door-open'));
        $this->assertSame('dato_viejo', $icono->serialize('dato_viejo'));
        $this->assertNull($icono->serialize(null));
    }

    public function testNoSerializaLoQueNoEsTexto(): void
    {
        $this->expectException(SerializationError::class);
        (new IconNameType())->serialize(['home']);
    }
}
