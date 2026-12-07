<?php

declare(strict_types=1);

namespace App\Tests\Salida;

use App\Salida\SalidaRechazada;
use App\Salida\Traslado\ReglasTraslado;
use App\Salida\Traslado\SolicitudTraslado;
use PHPUnit\Framework\TestCase;

/** Reglas puras del traslado de boletos (ADR-079). */
final class TrasladoTest extends TestCase
{
    private static function o(string $clave, int $asiento, int $sube, int $baja, int $salida = 1): array
    {
        return ["clave" => $clave, "salida" => $salida, "asiento" => $asiento, "sube" => $sube, "baja" => $baja];
    }

    public function testSinChoquesCuandoLosTramosNoSeSolapan(): void
    {
        // A→B y B→C comparten asiento; el mismo asiento en otra salida tampoco choca.
        $this->assertSame([], ReglasTraslado::choques([
            self::o("b1", 10, 0, 1),
            self::o("b2", 10, 1, 3),
            self::o("b3", 10, 0, 3, salida: 2),
            self::o("b4", 11, 0, 3),
        ]));
    }

    public function testChocanLosTramosQueSeSolapanEnElMismoAsiento(): void
    {
        $choques = ReglasTraslado::choques([
            self::o("b1", 10, 0, 2),
            self::o("b2", 10, 1, 3),
            self::o("r1-0", 10, 2, 3),
        ]);

        $this->assertCount(2, $choques);
        $this->assertSame(["b1", "b2"], [$choques[0][0], $choques[0][1]]);
        $this->assertSame(["b2", "r1-0"], [$choques[1][0], $choques[1][1]]);
        $this->assertSame(10, $choques[0]["asiento"]);
    }

    public function testIntercambioDeAsientosNoChoca(): void
    {
        // El estado final es lo que cuenta: 1 en el 11 y 2 en el 10.
        $this->assertSame([], ReglasTraslado::choques([self::o("b1", 11, 0, 3), self::o("b2", 10, 0, 3)]));
    }

    public function testSolicitudDeCambioDeBus(): void
    {
        $s = SolicitudTraslado::desdeArray(["bus" => 7, "movimientos" => [["boleto" => 3, "asiento" => 40], ["boleto" => "4", "asiento" => 41, "salida" => 9]]]);

        $this->assertTrue($s->esCambioDeBus());
        $this->assertNull($s->salidaId);
        $this->assertSame([3 => ["asiento" => 40, "salida" => null], 4 => ["asiento" => 41, "salida" => 9]], $s->movimientos);
    }

    public function testSolicitudExigeBusOSalidaPeroNoAmbos(): void
    {
        foreach ([[], ["bus" => 1, "salida" => 2]] as $datos) {
            try {
                SolicitudTraslado::desdeArray($datos + ["movimientos" => []]);
                $this->fail("Debió rechazarse.");
            } catch (SalidaRechazada $e) {
                $this->assertSame("destino", $e->codigo);
            }
        }
    }

    public function testSolicitudRechazaBoletosRepetidos(): void
    {
        $this->expectException(SalidaRechazada::class);
        SolicitudTraslado::desdeArray(["salida" => 2, "movimientos" => [["boleto" => 3, "asiento" => 40], ["boleto" => 3, "asiento" => 41]]]);
    }

    public function testVentaRepartidaEntreEmpresas(): void
    {
        // La 7 queda con un boleto en cada empresa; la 8 pasa entera; la 9 tiene un boleto sin empresa y otro con ella.
        $this->assertSame([7, 9], ReglasTraslado::ventasPartidas([
            ["venta" => 7, "empresa" => 1],
            ["venta" => 7, "empresa" => 2],
            ["venta" => 8, "empresa" => 2],
            ["venta" => 8, "empresa" => 2],
            ["venta" => 9, "empresa" => null],
            ["venta" => 9, "empresa" => 2],
        ]));
    }
}
