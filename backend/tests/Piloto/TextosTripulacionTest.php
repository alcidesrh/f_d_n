<?php

declare(strict_types=1);

namespace App\Tests\Piloto;

use App\Piloto\TextosTripulacion as T;
use PHPUnit\Framework\TestCase;

/** Un aviso por persona y por operación, con la lista de salidas (ADR-085). */
final class TextosTripulacionTest extends TestCase
{
    private const A = ['descripcion' => 'Guatemala → Flores, sáb 14 de dic, 5:30 a. m., bus 123', 'copiloto' => false];
    private const B = ['descripcion' => 'Flores → Guatemala, dom 15 de dic, 2:00 p. m., bus 123', 'copiloto' => true];

    public function testUnaSalida(): void
    {
        self::assertSame('Lo asignaron a la salida Guatemala → Flores, sáb 14 de dic, 5:30 a. m., bus 123. Está en Mis salidas.', T::texto(T::ASIGNADA, [self::A]));
        self::assertSame('Se anuló la salida Flores → Guatemala, dom 15 de dic, 2:00 p. m., bus 123.', T::texto(T::ANULADA, [self::B]));
    }

    public function testVariasSalidasMarcaElCopiloto(): void
    {
        $texto = T::texto(T::ASIGNADA, [self::A, self::B]);
        self::assertStringStartsWith('Lo asignaron a 2 salidas', $texto);
        self::assertStringContainsString("- Flores → Guatemala, dom 15 de dic, 2:00 p. m., bus 123 (de copiloto)", $texto);
    }

    public function testLaListaSeCorta(): void
    {
        $texto = T::texto(T::ELIMINADA, array_fill(0, T::MAX_LISTA + 3, self::A));
        self::assertStringEndsWith('- y 3 más.', $texto);
        self::assertSame(T::MAX_LISTA + 2, substr_count($texto, "\n") + 1);
    }
}
