<?php

declare(strict_types=1);

namespace App\Tests\Salida;

use App\Salida\BoletosSalida;
use PHPUnit\Framework\TestCase;

/** Cómo agrupa "Ver" una salida sus boletos. */
final class BoletosSalidaTest extends TestCase
{
    /** @return array<string, mixed> */
    private static function fila(int $id, int $asiento, array $datos = []): array
    {
        return [
            "id" => $id,
            "asiento" => $asiento,
            "usuario" => "Ana López",
            "cliente" => "PASAJERO",
            "creado" => "2026-12-01T10:00:00-06:00",
            "agencia" => null,
            "estacion" => "Guatemala",
            "canal" => "estacion",
            "sinCobro" => null,
            "estado" => "emitido",
            "desde" => null,
            "hacia" => null,
            ...$datos,
        ];
    }

    public function testAgrupaVigentesPorCanalEstacionYCobro(): void
    {
        $g = BoletosSalida::agrupar([
            self::fila(1, 9),
            self::fila(2, 3, ["sinCobro" => "cortesia"]),
            self::fila(3, 4, ["estacion" => "Flores", "sinCobro" => "voucher"]),
            self::fila(4, 5, ["canal" => "web", "estacion" => null, "usuario" => null]),
            self::fila(5, 6, ["canal" => "agencia", "agencia" => "Viajes Sol"]),
            self::fila(6, 7, ["estado" => "cancelado"]),
            self::fila(7, 1),
        ]);

        $v = $g["vigentes"];
        $this->assertSame(["Flores", "Guatemala"], array_column($v["estaciones"], "estacion"));
        $this->assertSame([3], array_column($v["estaciones"][0]["voucher"], "id"));
        $this->assertSame([7, 1], array_column($v["estaciones"][1]["facturados"], "id"));
        $this->assertSame([2], array_column($v["estaciones"][1]["cortesia"], "id"));
        $this->assertSame(["id", "asiento", "usuario", "cliente", "creado"], array_keys($v["estaciones"][1]["facturados"][0]));
        $this->assertSame(["id", "asiento", "cliente", "creado"], array_keys($v["web"][0]));
        $this->assertSame(["id", "asiento", "usuario", "cliente", "creado", "agencia"], array_keys($v["agencias"][0]));
        $this->assertSame("Viajes Sol", $v["agencias"][0]["agencia"]);
    }

    public function testReasignadosYAnulados(): void
    {
        $otra = ["id" => 99, "fecha" => "2026-12-02T08:00:00-06:00"];
        $g = BoletosSalida::agrupar([
            self::fila(1, 2, ["desde" => $otra]),
            self::fila(2, 3, ["estado" => "reasignado", "hacia" => $otra]),
            self::fila(3, 4, ["estado" => "reasignado"]),
            self::fila(4, 5, ["estado" => "anulado"]),
        ]);

        $this->assertSame([1], array_column($g["reasignados"]["recibidos"], "id"));
        $this->assertSame($otra, $g["reasignados"]["recibidos"][0]["salida"]);
        $this->assertSame([2], array_column($g["reasignados"]["enviados"], "id"));
        $this->assertSame([4], array_column($g["anulados"], "id"));
        // El que llegó de otra salida también ocupa asiento aquí.
        $this->assertSame([1], array_column($g["vigentes"]["estaciones"][0]["facturados"], "id"));
    }
}
