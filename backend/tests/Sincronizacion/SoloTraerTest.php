<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion;

use App\Sincronizacion\Legado\ConexionLegado;
use App\Sincronizacion\Legado\InstaladorLegado;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Una instancia «solo traer» escribe en el legado solo su cola y su fila (ADR-084). */
final class SoloTraerTest extends TestCase
{
    public function testSuColaYSuFilaPasan(): void
    {
        ConexionLegado::exigirSoloSync("UPDATE sync_cola SET procesado = GETDATE(), error = NULL WHERE instancia = :yo AND id IN (1)");
        ConexionLegado::exigirSoloSync("DELETE TOP (2000) FROM sync_cola WHERE instancia = :yo AND procesado < DATEADD(day, -7, GETDATE())");
        ConexionLegado::exigirSoloSync("UPDATE sync_instancia SET visto_en = GETDATE(), version_codigo = :v WHERE nombre = :n");
        ConexionLegado::exigirSoloSync("IF EXISTS (SELECT 1 FROM sync_instancia WHERE nombre = :n1)
            UPDATE sync_instancia SET activa = 1 WHERE nombre = :n2
         ELSE
            INSERT INTO sync_instancia (nombre, activa) VALUES (:n3, 1)");
        $this->addToAssertionCount(1);
    }

    /** @return iterable<array{string}> */
    public static function escriturasDeOtros(): iterable
    {
        yield ["SET NOCOUNT ON; DECLARE @ids TABLE (id BIGINT); INSERT INTO [boleto] ([a]) OUTPUT INSERTED.id INTO @ids VALUES (:a)"];
        yield ["UPDATE boleto SET estado_id = 4 WHERE id = 1"];
        yield ["update dbo.encomienda set x = 1"];
        yield ["DELETE FROM [dbo].[cliente] WHERE id = 1"];
        yield ["DELETE TOP (10) FROM cliente"];
        yield ["INSERT boleto_bitacora (a) VALUES (1)"];
        // La configuración y el esquema son de la principal.
        yield ["UPDATE sync_config SET activo = 0 WHERE id = 1"];
        yield ["UPDATE sync_config SET si_falla = :m WHERE id = 1"];
        yield ["DROP TABLE dbo.sync_cola"];
        yield ["ALTER TABLE dbo.sync_config ADD x INT"];
        yield ["EXEC sp_rename 'dbo.sync_cola', 'x'"];
        yield ["TRUNCATE TABLE sync_cola"];
    }

    #[DataProvider("escriturasDeOtros")]
    public function testNoEscribeFueraDeSuColaNiCambiaElEsquema(string $sql): void
    {
        $this->expectException(\LogicException::class);
        ConexionLegado::exigirSoloSync($sql);
    }

    public function testNoInstalaNiDesinstala(): void
    {
        $dir = dirname(__DIR__, 2) . "/src/Sincronizacion/Legado/sql";
        foreach (["instalar.sql", "triggers.sql", "desinstalar.sql"] as $archivo) {
            $lote = InstaladorLegado::lotes((string) file_get_contents("{$dir}/{$archivo}"))[0];
            try {
                ConexionLegado::exigirSoloSync($lote);
                self::fail("{$archivo} pasaría en modo «solo traer»");
            } catch (\LogicException) {
                $this->addToAssertionCount(1);
            }
        }
    }

    public function testLaMarcaDeLaSesionLlevaElNombreDeLaInstancia(): void
    {
        self::assertSame(ConexionLegado::MARCA, ConexionLegado::marca(""), "sin nombre, 'FDNSYNC' como en la versión 1");
        self::assertSame(ConexionLegado::MARCA, ConexionLegado::marca("Con Espacios"));
        $marca = ConexionLegado::marca("laptop");
        self::assertStringStartsWith(ConexionLegado::MARCA . "3A", $marca, "'FDNSYNC:'");
        self::assertSame("FDNSYNC:" . str_pad("laptop", 40), hex2bin(substr($marca, 2)));
        self::assertLessThanOrEqual(2 + 2 * 128, strlen(ConexionLegado::marca(str_repeat("a", 40))), "cabe en CONTEXT_INFO");
    }

    public function testNombresDeInstancia(): void
    {
        foreach (["vps", "laptop", "laptop-alcides", "dev_2", str_repeat("a", 40)] as $bueno) {
            self::assertTrue(ConexionLegado::nombreValido($bueno), $bueno);
        }
        foreach (["", "VPS", "con espacio", "-vps", str_repeat("a", 41), "vps'; DROP"] as $malo) {
            self::assertFalse(ConexionLegado::nombreValido($malo), $malo);
        }
    }
}
