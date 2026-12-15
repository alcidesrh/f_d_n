<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion;

use App\Sincronizacion\Nuevo\CobroAgencia;
use PHPUnit\Framework\TestCase;

final class CobroAgenciaTest extends TestCase
{
    public function testPrimeroElSaldo(): void
    {
        $this->assertSame([false, false], CobroAgencia::repartir(50000, 10000, [25000, 25000]));
    }

    public function testLaBonificacionCuandoElSaldoNoAlcanza(): void
    {
        $this->assertSame([true], CobroAgencia::repartir(5000, 30000, [25000]));
        $this->assertSame([false, true], CobroAgencia::repartir(30000, 30000, [25000, 25000]));
    }

    public function testLosMasGrandesPrimeroParaQueQuepanLosMasPosibles(): void
    {
        // En orden (250 del saldo, 300 ya no cabe en ninguna); al revés caben los dos.
        $this->assertSame([true, false], CobroAgencia::repartir(30000, 25000, [25000, 30000]));
    }

    public function testCadaVoucherSaleEnteroDeUnaBolsa(): void
    {
        // Suman 300 entre las dos, pero ninguna sola cubre 250.
        $this->assertNull(CobroAgencia::repartir(15000, 15000, [25000]));
        $this->assertNull(CobroAgencia::repartir(0, 0, [100]));
    }

    public function testLoQueNoCobraNoPideSaldo(): void
    {
        // Una reasignación: voucher en cero.
        $this->assertSame([false], CobroAgencia::repartir(0, 0, [0]));
        $this->assertSame([], CobroAgencia::repartir(0, 0, []));
    }
}
