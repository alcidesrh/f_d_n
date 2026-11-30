<?php

declare(strict_types=1);

namespace App\Tests\Entity;

use App\Entity\BoletoTarifa;
use App\GraphQL\Type\Definition\DateType;
use App\GraphQL\Type\Definition\TimeType;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;
use Symfony\Component\Serializer\SerializerInterface;

/**
 * Lo que manda el formulario por GraphQL (fechas `Y-m-d` por el escalar `Date`,
 * horas `H:i` por `Time`) tiene que llegar a la tarifa en la vigencia y en el horario.
 */
final class BoletoTarifaVigenciaTest extends KernelTestCase
{
    public function testLaVigenciaYElHorarioLleganDesdeLosEscalares(): void
    {
        self::bootKernel();
        $serializador = self::getContainer()->get(SerializerInterface::class);
        $hora = new TimeType();

        $tarifa = $serializador->denormalize([
            'nombre' => 'Prueba',
            'vigenteDesde' => (new DateType())->parseValue('2026-10-31'),
            'horaDesde' => $hora->parseValue('22:15'),
            'horaHasta' => null,
        ], BoletoTarifa::class, 'json');

        $this->assertSame('2026-10-31', $tarifa->getVigenteDesde()->format('Y-m-d'));
        $this->assertSame('22:15', $tarifa->getHoraDesde()?->format('H:i'));
        $this->assertNull($tarifa->getHoraHasta());
    }

    public function testRechazaUnaFechaQueNoEsYMD(): void
    {
        $this->expectException(\GraphQL\Error\Error::class);
        (new DateType())->parseValue('31/10/2026');
    }

    public function testElHorarioNoAceptaUnaFecha(): void
    {
        $this->expectException(\GraphQL\Error\Error::class);
        (new TimeType())->parseValue('2026-10-31');
    }
}
