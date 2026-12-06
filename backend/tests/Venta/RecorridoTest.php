<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\Enum\PrecisionHora;
use App\Venta\Itinerario;
use App\Venta\Recorrido;
use App\Venta\Tramo;
use PHPUnit\Framework\TestCase;

final class RecorridoTest extends TestCase
{
    /** Salida A(1) → B(2, inactivo) → C(3) → D(4) → E(5): horas exacta, estimadas y una desconocida. */
    private static function abcde(): Itinerario
    {
        return Itinerario::deParadas([1, 2, 3, 4, 5], [], [
            1 => ["hora" => new \DateTimeImmutable("2026-10-10 06:00"), "precision" => PrecisionHora::EXACTA],
            2 => ["hora" => new \DateTimeImmutable("2026-10-10 06:00"), "precision" => PrecisionHora::DESCONOCIDA],
            3 => ["hora" => new \DateTimeImmutable("2026-10-10 08:00"), "precision" => PrecisionHora::ESTIMADA],
            4 => ["hora" => new \DateTimeImmutable("2026-10-10 06:00"), "precision" => PrecisionHora::DESCONOCIDA],
            5 => ["hora" => new \DateTimeImmutable("2026-10-11 01:30"), "precision" => PrecisionHora::ESTIMADA],
        ]);
    }

    /** @return array<int, array{nombre: string, activo: bool, icono?: ?string}> */
    private static function enclaves(): array
    {
        return [
            1 => ["nombre" => "A", "activo" => true],
            2 => ["nombre" => "B", "activo" => false],
            3 => ["nombre" => "C", "activo" => true, "icono" => "storefront-outline"],
            4 => ["nombre" => "D", "activo" => true],
            5 => ["nombre" => "E", "activo" => true],
        ];
    }

    public function testParadasConSuHoraSinLasInactivasDeEnMedio(): void
    {
        $r = Recorrido::de(self::abcde(), new Tramo(2, 4), self::enclaves());

        $this->assertSame(["A", "C", "D", "E"], array_column($r["paradas"], "nombre"));
        $this->assertSame([1, 3, 4, 5], array_column($r["paradas"], "id"));
        $this->assertSame([null, "storefront-outline", null, null], array_column($r["paradas"], "icono"), "sin ícono, nulo: la página pone el de por defecto");
        $this->assertSame(1, $r["sube"], "C, ya sin B delante");
        $this->assertSame(3, $r["baja"]);
        $this->assertSame("2026-10-10T06:00:00", substr((string) $r["paradas"][0]["hora"], 0, 19));
        $this->assertFalse($r["paradas"][0]["aprox"], "en el origen la hora es exacta");
        $this->assertTrue($r["paradas"][1]["aprox"]);
        $this->assertNull($r["paradas"][2]["hora"], "desconocida: no se inventa");
        $this->assertFalse($r["paradas"][2]["aprox"]);
    }

    public function testLasPuntasSiempreEstanAunqueSeanInactivas(): void
    {
        $r = Recorrido::de(self::abcde(), new Tramo(1, 3), self::enclaves());

        $this->assertSame(["A", "B", "C", "D", "E"], array_column($r["paradas"], "nombre"), "sube en B");
        $this->assertSame([1, 3], [$r["sube"], $r["baja"]]);
    }

    public function testViajeCompleto(): void
    {
        $r = Recorrido::de(self::abcde(), new Tramo(0, 4), self::enclaves());

        $this->assertSame([0, 3], [$r["sube"], $r["baja"]]);
    }

    public function testSinTarifaConOtraParadaNoAparecenLasDeEnMedio(): void
    {
        $r = Recorrido::de(self::abcde(), new Tramo(0, 4), self::enclaves(), [1, 3, 5]);

        $this->assertSame(["A", "C", "E"], array_column($r["paradas"], "nombre"), "D no tiene tarifa con ninguna");
        $this->assertSame([0, 2], [$r["sube"], $r["baja"]]);
    }
}
