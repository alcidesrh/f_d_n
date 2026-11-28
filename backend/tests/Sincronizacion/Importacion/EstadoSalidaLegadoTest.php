<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion\Importacion;

use App\Entity\Enum\EstadoSalida;
use App\Sincronizacion\Legado\Importacion\EstadoSalidaLegado;
use PHPUnit\Framework\TestCase;

final class EstadoSalidaLegadoTest extends TestCase
{
    /** La venta tardía en el legado (ADR-074): allá sigue programada. */
    public function testElLegadoNoHaceRetrocederLaSalida(): void
    {
        $this->assertSame(EstadoSalida::INICIADA, EstadoSalidaLegado::resultante(EstadoSalida::INICIADA, EstadoSalida::PROGRAMADA));
        $this->assertSame(EstadoSalida::INICIADA, EstadoSalidaLegado::resultante(EstadoSalida::INICIADA, EstadoSalida::ABORDANDO));
        $this->assertSame(EstadoSalida::FINALIZADA, EstadoSalidaLegado::resultante(EstadoSalida::FINALIZADA, EstadoSalida::PROGRAMADA));
        $this->assertSame(EstadoSalida::FINALIZADA, EstadoSalidaLegado::resultante(EstadoSalida::FINALIZADA, EstadoSalida::ABORDANDO));
        $this->assertSame(EstadoSalida::FINALIZADA, EstadoSalidaLegado::resultante(EstadoSalida::FINALIZADA, EstadoSalida::INICIADA), "iniciada allá, finalizada por la hora aquí");
        $this->assertSame(EstadoSalida::ABORDANDO, EstadoSalidaLegado::resultante(EstadoSalida::ABORDANDO, EstadoSalida::PROGRAMADA), "el abordaje de aquí");
    }

    public function testLoQueAvanzaEnElLegadoSeAplica(): void
    {
        $this->assertSame(EstadoSalida::ABORDANDO, EstadoSalidaLegado::resultante(EstadoSalida::PROGRAMADA, EstadoSalida::ABORDANDO));
        $this->assertSame(EstadoSalida::INICIADA, EstadoSalidaLegado::resultante(EstadoSalida::ABORDANDO, EstadoSalida::INICIADA));
        $this->assertSame(EstadoSalida::FINALIZADA, EstadoSalidaLegado::resultante(EstadoSalida::PROGRAMADA, EstadoSalida::FINALIZADA));
        $this->assertSame(EstadoSalida::FINALIZADA, EstadoSalidaLegado::resultante(EstadoSalida::INICIADA, EstadoSalida::FINALIZADA));
        $this->assertSame(EstadoSalida::FINALIZADA, EstadoSalidaLegado::resultante(EstadoSalida::CANCELADA, EstadoSalida::FINALIZADA));
    }

    public function testLaCancelacionDelLegadoSeAplicaSiempre(): void
    {
        foreach (EstadoSalida::cases() as $aqui) {
            $this->assertSame(EstadoSalida::CANCELADA, EstadoSalidaLegado::resultante($aqui, EstadoSalida::CANCELADA), $aqui->value);
        }
    }

    /** La cancelación de aquí no se lleva al legado: si allá sigue viva, manda allá. */
    public function testUnaCanceladaAquiTomaElEstadoDelLegado(): void
    {
        $this->assertSame(EstadoSalida::PROGRAMADA, EstadoSalidaLegado::resultante(EstadoSalida::CANCELADA, EstadoSalida::PROGRAMADA));
        $this->assertSame(EstadoSalida::INICIADA, EstadoSalidaLegado::resultante(EstadoSalida::CANCELADA, EstadoSalida::INICIADA));
    }

    public function testSinCambio(): void
    {
        foreach (EstadoSalida::cases() as $estado) {
            $this->assertSame($estado, EstadoSalidaLegado::resultante($estado, $estado), $estado->value);
        }
    }
}
