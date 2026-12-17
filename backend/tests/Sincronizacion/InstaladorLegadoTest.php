<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion;

use App\Sincronizacion\Legado\InstaladorLegado;
use PHPUnit\Framework\TestCase;

final class InstaladorLegadoTest extends TestCase
{
    private const TRIGGERS = ["trg_sync_boleto", "trg_sync_cliente", "trg_sync_encomienda", "trg_sync_encomienda_bitacora", "trg_sync_salida", "trg_sync_factura_generada", "trg_sync_proteger_boleto", "trg_sync_proteger_factura_generada", "trg_sync_proteger_encomienda"];

    public function testLosLotesSeSeparanPorGoComoEnSqlcmd(): void
    {
        $lotes = InstaladorLegado::lotes("-- comentario\nCREATE TABLE a (id INT);\nGO\n\n  go  \nCREATE TRIGGER t ON a AFTER INSERT AS\nBEGIN\n  SELECT 'GO';\nEND\nGO\n-- solo comentario\nGO\n");
        $this->assertCount(2, $lotes);
        $this->assertStringContainsString("CREATE TABLE a", $lotes[0]);
        $this->assertStringContainsString("SELECT 'GO';", $lotes[1], "un GO dentro de una línea no corta");
    }

    public function testLosScriptsDelModuloSonValidos(): void
    {
        $dir = dirname(__DIR__, 2) . "/src/Sincronizacion/Legado/sql";
        $tablas = InstaladorLegado::lotes((string) file_get_contents("{$dir}/instalar.sql"));
        $triggers = InstaladorLegado::lotes((string) file_get_contents("{$dir}/triggers.sql"));
        $desinstalar = InstaladorLegado::lotes((string) file_get_contents("{$dir}/desinstalar.sql"));
        foreach (self::TRIGGERS as $trigger) {
            // Se crea vacío si falta y se altera: sin el instante sin trigger de DROP + CREATE.
            $this->assertNotEmpty(array_filter($triggers, static fn(string $l) => str_contains($l, "IS NULL EXEC('CREATE TRIGGER dbo.{$trigger} ")), "crea {$trigger} si falta");
            $this->assertNotEmpty(array_filter($triggers, static fn(string $l) => str_starts_with($l, "ALTER TRIGGER dbo.{$trigger} ")), "altera {$trigger}");
            $this->assertNotEmpty(array_filter($desinstalar, static fn(string $l) => str_contains($l, "DROP TRIGGER dbo.{$trigger}")), "desinstala {$trigger}");
        }
        foreach ([...$tablas, ...$triggers] as $lote) {
            // Un INSERT con IDENTITY dentro de un trigger cambia @@IDENTITY, que el
            // legado lee como id de la fila que insertó: sync_cola usa una secuencia.
            $this->assertStringNotContainsString("IDENTITY(", $lote, "sin IDENTITY");
            $this->assertStringNotContainsString("DROP TRIGGER", $lote, "los triggers se alteran, no se quitan");
            if (str_starts_with($lote, "ALTER TRIGGER")) {
                $this->assertStringContainsString("0x46444E53594E43", $lote, "todo trigger mira si escribe FDN");
                if (!str_contains($lote, "proteger")) {
                    $this->assertStringContainsString("dbo.sync_cola", $lote);
                    $this->assertStringContainsString("s.activa = 1 AND (@de IS NULL OR s.nombre <> @de)", $lote, "a cada instancia activa menos a la que escribió");
                }
            }
        }
        foreach (["sync_config", "sync_instancia", "sync_cola", "sync_cambio"] as $tabla) {
            $this->assertNotEmpty(array_filter($desinstalar, static fn(string $l) => str_contains($l, "DROP TABLE dbo.{$tabla}")), "desinstala {$tabla}");
        }
    }
}
