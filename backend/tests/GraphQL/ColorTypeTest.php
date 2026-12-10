<?php

declare(strict_types=1);

namespace App\Tests\GraphQL;

use App\Attribute\Color;
use App\GraphQL\Type\Definition\ColorType;
use GraphQL\Error\Error;
use GraphQL\Error\SerializationError;
use GraphQL\Language\AST\IntValueNode;
use GraphQL\Language\AST\StringValueNode;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** El escalar `Color`: rampas de la paleta de entrada; lo guardado, tal cual de salida. */
final class ColorTypeTest extends TestCase
{
    public function testAceptaLasRampasDeLaPaleta(): void
    {
        $color = new ColorType();

        foreach (Color::RAMPAS as $rampa) {
            $this->assertSame($rampa, $color->parseValue($rampa));
        }
        $this->assertSame('emerald', $color->parseLiteral(new StringValueNode(['value' => 'emerald'])));
    }

    /** @return iterable<string, array{mixed}> */
    public static function noSonRampas(): iterable
    {
        yield 'hexadecimal' => ['#3b82f6'];
        yield 'mayúsculas' => ['Blue'];
        yield 'con paso' => ['blue-500'];
        yield 'rampa que no se ofrece' => ['zinc'];
        yield 'vacío' => [''];
        yield 'número' => [500];
    }

    #[DataProvider('noSonRampas')]
    public function testRechazaLoQueNoEsUnaRampa(mixed $valor): void
    {
        $this->expectException(Error::class);
        (new ColorType())->parseValue($valor);
    }

    public function testRechazaUnLiteralQueNoEsTexto(): void
    {
        $this->expectException(Error::class);
        (new ColorType())->parseLiteral(new IntValueNode(['value' => '1']));
    }

    public function testLeeLoGuardadoTalCual(): void
    {
        $color = new ColorType();

        $this->assertSame('blue', $color->serialize('blue'));
        $this->assertSame('dato_viejo', $color->serialize('dato_viejo'));
        $this->assertNull($color->serialize(null));
    }

    public function testNoSerializaLoQueNoEsTexto(): void
    {
        $this->expectException(SerializationError::class);
        (new ColorType())->serialize(['blue']);
    }
}
