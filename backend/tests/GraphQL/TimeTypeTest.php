<?php

declare(strict_types=1);

namespace App\Tests\GraphQL;

use App\GraphQL\Type\Definition\TimeType;
use GraphQL\Error\Error;
use GraphQL\Error\SerializationError;
use GraphQL\Language\AST\IntValueNode;
use GraphQL\Language\AST\StringValueNode;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** El escalar `Time`: `HH:mm` de entrada y de salida. */
final class TimeTypeTest extends TestCase
{
    public function testAceptaHorasHHmm(): void
    {
        $hora = new TimeType();

        $this->assertSame('14:00', $hora->parseValue('14:00'));
        $this->assertSame('00:00', $hora->parseValue('00:00'));
        $this->assertSame('23:59', $hora->parseLiteral(new StringValueNode(['value' => '23:59'])));
    }

    /** @return iterable<string, array{mixed}> */
    public static function noSonHoras(): iterable
    {
        yield 'fecha' => ['2026-10-31'];
        yield 'con segundos' => ['14:00:00'];
        yield 'hora 24' => ['24:00'];
        yield 'minuto 60' => ['14:60'];
        yield 'sin cero' => ['9:30'];
        yield 'sin dos puntos' => ['1400'];
        yield 'datetime' => ['1970-01-01T14:00:00-06:00'];
        yield 'vacía' => [''];
        yield 'número' => [1400];
    }

    #[DataProvider('noSonHoras')]
    public function testRechazaLoQueNoEsHHmm(mixed $valor): void
    {
        $this->expectException(Error::class);
        (new TimeType())->parseValue($valor);
    }

    public function testRechazaUnLiteralQueNoEsTexto(): void
    {
        $this->expectException(Error::class);
        (new TimeType())->parseLiteral(new IntValueNode(['value' => '1400']));
    }

    public function testLeeLaHoraSinCambiarlaDeZona(): void
    {
        $hora = new TimeType();

        // Lo que entrega el normalizador de API Platform para una columna TIME.
        $this->assertSame('14:00', $hora->serialize('1970-01-01T14:00:00-06:00'));
        $this->assertSame('22:15', $hora->serialize('1970-01-01T22:15:00+00:00'));
        $this->assertSame('04:05', $hora->serialize(new \DateTime('1970-01-01 04:05:59')));
        $this->assertNull($hora->serialize(null));
    }

    public function testNoSerializaLoQueNoEsUnaHora(): void
    {
        $this->expectException(SerializationError::class);
        (new TimeType())->serialize('no es hora');
    }
}
