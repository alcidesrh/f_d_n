<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion;

use App\Sincronizacion\Legado\ConexionLegado;
use App\Sincronizacion\Legado\Importacion\SondaLegado;
use App\Sincronizacion\Legado\InstaladorLegado;
use App\Sincronizacion\Legado\Instancias;
use App\Sincronizacion\Legado\NoEsPrincipal;
use PHPUnit\Framework\TestCase;

/**
 * Las tablas y triggers de la sincronización contra un SQL Server de verdad
 * (ADR-084), con un legado mínimo de juguete: varias instancias, cada una con
 * su cola, y solo la principal escribe.
 *
 * Se salta si no hay un SQL Server de pruebas. Uno desechable:
 *
 *     docker run -d --name mssql-prueba --network f_d_n_default -e ACCEPT_EULA=Y \
 *       -e MSSQL_SA_PASSWORD=<clave> mcr.microsoft.com/mssql/server:2019-latest
 *     docker exec -e LEGADO_PRUEBA_HOST=mssql-prueba -e LEGADO_PRUEBA_CLAVE=<clave> backend \
 *       php bin/phpunit -c phpunit.dist.xml tests/Sincronizacion/LegadoSqlServerTest.php
 *
 * Crea y borra la base `fdn_prueba_sync`: nunca contra el servidor del legado.
 */
final class LegadoSqlServerTest extends TestCase
{
    private const BASE = "fdn_prueba_sync";

    private static string $host;
    private static string $puerto;
    private static string $usuario;
    private static string $clave;

    public static function setUpBeforeClass(): void
    {
        $host = (string) getenv("LEGADO_PRUEBA_HOST");
        if ($host === "") {
            self::markTestSkipped("Sin LEGADO_PRUEBA_HOST: no hay un SQL Server de pruebas.");
        }
        if ($host === (string) getenv("systemfdn_host")) {
            self::fail("LEGADO_PRUEBA_HOST es el servidor del legado: esta prueba crea y borra bases.");
        }
        self::$host = $host;
        self::$puerto = (string) (getenv("LEGADO_PRUEBA_PUERTO") ?: "1433");
        self::$usuario = (string) (getenv("LEGADO_PRUEBA_USUARIO") ?: "sa");
        self::$clave = (string) getenv("LEGADO_PRUEBA_CLAVE");
        $master = self::pdo("master");
        $master->exec("IF DB_ID('" . self::BASE . "') IS NOT NULL BEGIN ALTER DATABASE " . self::BASE . " SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE " . self::BASE . "; END");
        $master->exec("CREATE DATABASE " . self::BASE);
        // Como el legado: SQL Server 2012.
        $master->exec("ALTER DATABASE " . self::BASE . " SET COMPATIBILITY_LEVEL = 110");
        $base = self::pdo(self::BASE);
        $base->exec(ConexionLegado::OPCIONES_SESION);
        foreach ([
            "CREATE TABLE salida (id BIGINT IDENTITY PRIMARY KEY, estado_id INT NULL)",
            "CREATE TABLE factura_generada (id BIGINT IDENTITY PRIMARY KEY, fecha_anulacion DATETIME NULL)",
            "CREATE TABLE boleto (id BIGINT IDENTITY PRIMARY KEY, salida_id BIGINT NULL, estado_id INT NULL, identificador_web NVARCHAR(100) NULL, reasignado_id BIGINT NULL, factura_generada_id BIGINT NULL)",
            "CREATE TABLE cliente (id BIGINT IDENTITY PRIMARY KEY, nombre NVARCHAR(100) NULL)",
            "CREATE TABLE encomienda (id BIGINT IDENTITY PRIMARY KEY, identificador_web NVARCHAR(100) NULL)",
            "CREATE TABLE encomienda_bitacora (id BIGINT IDENTITY PRIMARY KEY, encomienda_id BIGINT NOT NULL, estado_id INT NULL)",
        ] as $sql) {
            $base->exec($sql);
        }
    }

    public static function tearDownAfterClass(): void
    {
        if (isset(self::$host)) {
            self::pdo("master")->exec("IF DB_ID('" . self::BASE . "') IS NOT NULL BEGIN ALTER DATABASE " . self::BASE . " SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE " . self::BASE . "; END");
        }
    }

    public function testVariasInstanciasCadaUnaConSuCola(): void
    {
        $vps = $this->conexion("vps");
        $laptop = $this->conexion("laptop", soloTraer: true);
        $legado = self::pdo(self::BASE);
        $legado->exec(ConexionLegado::OPCIONES_SESION);

        // Instala la principal.
        $this->instalador($vps)->instalar();
        self::assertSame("vps", $vps->principal(fresca: true));
        self::assertSame(Instancias::VERSION_ESQUEMA, (new Instancias($vps))->versionLegado());
        self::assertNull((new Instancias($vps))->impedimento());
        self::assertSame("https://fdn.prueba", $this->valor("SELECT fdn_url FROM sync_config"));

        // Lo que hace el legado se anota a la principal; @@IDENTITY sigue siendo el del boleto.
        $boleto = $this->insertarBoleto($legado, null);
        self::assertSame(["vps"], $this->colaDe("boleto", $boleto));

        // La laptop se da de alta y desde ahí también le toca.
        $instanciasLaptop = new Instancias($laptop);
        self::assertStringContainsString("no está dada de alta", (string) $instanciasLaptop->impedimento());
        // Hereda lo que la principal no procesó: con la copia de su base, nada se pierde.
        self::assertSame(["borradas" => 0, "heredadas" => 1], $instanciasLaptop->alta());
        self::assertSame(["laptop", "vps"], $this->colaDe("boleto", $boleto));
        $vps->ejecutar("UPDATE sync_cola SET procesado = GETDATE() WHERE instancia = 'vps'");
        $vps->ejecutar("UPDATE sync_cola SET procesado = GETDATE() WHERE instancia = 'laptop'");
        self::assertNull($instanciasLaptop->impedimento());
        $otro = $this->insertarBoleto($legado, null);
        self::assertSame(["laptop", "vps"], $this->colaDe("boleto", $otro));

        // Lo que escribe la principal le llega solo a la laptop; 'FDNSYNC' sin nombre, a nadie.
        $vps->ejecutar("UPDATE boleto SET estado_id = 2 WHERE id = :id", ["id" => $boleto]);
        self::assertSame(["laptop", "vps"], $this->colaDe("boleto", $boleto), "la fila de antes (vps) y la nueva (laptop)");
        self::assertSame(1, (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE tabla = 'boleto' AND registro_id = {$boleto} AND instancia = 'laptop' AND procesado IS NULL"));
        $viejo = self::pdo(self::BASE);
        $viejo->exec(ConexionLegado::OPCIONES_SESION);
        $viejo->exec("SET CONTEXT_INFO " . ConexionLegado::MARCA);
        $antes = (int) $this->valor("SELECT COUNT(*) FROM sync_cola");
        $viejo->exec("UPDATE boleto SET estado_id = 1 WHERE id = {$boleto}");
        self::assertSame($antes, (int) $this->valor("SELECT COUNT(*) FROM sync_cola"));

        // Una bitácora de encomienda con varias filas: una por instancia, no por fila.
        $legado->exec("INSERT INTO encomienda (identificador_web) VALUES (NULL)");
        $encomienda = (int) $legado->query("SELECT MAX(id) FROM encomienda")->fetchColumn();
        $legado->exec("INSERT INTO encomienda_bitacora (encomienda_id, estado_id) VALUES ({$encomienda}, 1), ({$encomienda}, 2)");
        self::assertSame(4, (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE tabla = 'encomienda' AND registro_id = {$encomienda}"), "2 por la encomienda y 2 por su bitácora de dos filas");

        // Solo la principal escribe en el legado.
        try {
            $laptop->ejecutar("UPDATE boleto SET estado_id = 4 WHERE id = :id", ["id" => $boleto]);
            self::fail("la laptop escribió un boleto");
        } catch (\LogicException $e) {
            self::assertStringContainsString("solo traer", $e->getMessage());
        }
        $olvido = $this->conexion("laptop");
        try {
            $olvido->ejecutar("UPDATE boleto SET estado_id = 4 WHERE id = :id", ["id" => $boleto]);
            self::fail("una instancia sin «solo traer» que no es la principal escribió");
        } catch (NoEsPrincipal $e) {
            self::assertSame("vps", $e->principal);
        }
        self::assertStringContainsString("no es la principal", (string) (new Instancias($olvido))->impedimento());
        try {
            $this->instalador($olvido)->instalar();
            self::fail("instaló otra que no es la principal");
        } catch (\RuntimeException $e) {
            self::assertStringContainsString("--tomar-principal", $e->getMessage());
        }
        try {
            $this->instalador($laptop)->instalar();
            self::fail("instaló una «solo traer»");
        } catch (\RuntimeException $e) {
            self::assertStringContainsString("solo trae", $e->getMessage());
        }

        // Lo que nació en FDN no lo anula el legado; la principal sí.
        $vps->ejecutar("UPDATE boleto SET identificador_web = 'FDN:1' WHERE id = :id", ["id" => $otro]);
        try {
            $legado->exec("UPDATE boleto SET estado_id = 4 WHERE id = {$otro}");
            self::fail("el legado anuló un boleto FDN:");
        } catch (\PDOException $e) {
            // dblib no da el número del THROW (51001): da el mensaje.
            self::assertStringContainsString("se vendió en el sistema nuevo", $e->getMessage());
        }
        $vps->ejecutar("UPDATE boleto SET estado_id = 4 WHERE id = :id", ["id" => $otro]);
        self::assertSame(4, (int) $this->valor("SELECT estado_id FROM boleto WHERE id = {$otro}"));

        // Volver a instalar no pierde lo pendiente.
        $pendientes = (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE procesado IS NULL");
        $this->instalador($vps)->instalar();
        self::assertSame($pendientes, (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE procesado IS NULL"));

        // Sin latido, la principal la da de baja y borra su cola; al volver, alta de nuevo.
        $vps->ejecutar("UPDATE sync_instancia SET alta = DATEADD(day, -5, GETDATE()), visto_en = DATEADD(day, -4, GETDATE()) WHERE nombre = 'laptop'");
        $instanciasVps = new Instancias($vps);
        $purga = $instanciasVps->purgar();
        self::assertSame(1, $purga["bajas"]);
        self::assertGreaterThan(0, $purga["borradas"]);
        self::assertSame(0, (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE instancia = 'laptop'"));
        self::assertStringContainsString("de baja", (string) $instanciasLaptop->impedimento());
        $this->insertarBoleto($legado, null);
        self::assertSame(0, (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE instancia = 'laptop'"), "de baja no se le anota");
        $vps->ejecutar("UPDATE sync_cola SET procesado = GETDATE() WHERE instancia = 'vps'");
        self::assertSame(0, $instanciasLaptop->alta()["heredadas"], "la principal ya procesó todo");
        $this->insertarBoleto($legado, null);
        self::assertSame(1, (int) $this->valor("SELECT COUNT(*) FROM sync_cola WHERE instancia = 'laptop'"));
        $lista = array_column($instanciasVps->lista(), null, "nombre");
        self::assertTrue($lista["vps"]["principal"]);
        self::assertSame(1, $lista["laptop"]["pendientes"]);

        // Baja desde ella misma; la principal no se da de baja.
        self::assertSame(1, $instanciasLaptop->baja(null, "prueba"));
        try {
            $instanciasVps->baja(null, "prueba");
            self::fail("la principal se dio de baja");
        } catch (\RuntimeException) {
            $this->addToAssertionCount(1);
        }

        // Tomar la principal: la otra queda «solo traer».
        $this->instalador($olvido)->instalar(tomarPrincipal: true);
        self::assertSame("laptop", $olvido->principal(fresca: true));
        self::assertSame(1, (int) $this->valor("SELECT solo_traer FROM sync_instancia WHERE nombre = 'vps'"));
        $this->instalador($vps)->instalar(tomarPrincipal: true);
        self::assertSame("vps", $vps->principal(fresca: true));

        // Desinstalar: solo la principal.
        try {
            $this->instalador($laptop)->desinstalar();
            self::fail("desinstaló una «solo traer»");
        } catch (\RuntimeException) {
            $this->addToAssertionCount(1);
        }
        $this->instalador($vps)->desinstalar();
        self::assertSame(0, (int) $this->valor("SELECT COUNT(*) FROM sys.triggers WHERE name LIKE 'trg_sync%'"));
        self::assertNull($this->valor("SELECT OBJECT_ID('dbo.sync_cola')"));
        $this->insertarBoleto($legado, null);
    }

    private function conexion(string $instancia, bool $soloTraer = false): ConexionLegado
    {
        return new ConexionLegado(
            new SondaLegado(self::$host, (int) self::$puerto, self::BASE, self::$usuario, self::$clave),
            self::$host, self::$puerto, self::BASE, self::$usuario, self::$clave,
            soloTraer: $soloTraer,
            instancia: $instancia,
        );
    }

    private function instalador(ConexionLegado $conexion): InstaladorLegado
    {
        return new InstaladorLegado($conexion, "https://fdn.prueba/", "clave-de-prueba");
    }

    /** Un boleto nuevo desde una sesión del legado; comprueba que `@@IDENTITY` sea el suyo. */
    private function insertarBoleto(\PDO $legado, ?string $web): int
    {
        $st = $legado->prepare("INSERT INTO boleto (salida_id, estado_id, identificador_web) VALUES (1, 1, :w); SELECT CAST(@@IDENTITY AS BIGINT) AS identidad, CAST(SCOPE_IDENTITY() AS BIGINT) AS ambito");
        $st->execute(["w" => $web]);
        do {
            $fila = $st->columnCount() > 0 ? $st->fetch(\PDO::FETCH_ASSOC) : false;
        } while ($fila === false && $st->nextRowset());
        self::assertIsArray($fila);
        self::assertSame((int) $fila["ambito"], (int) $fila["identidad"], "el trigger no cambia @@IDENTITY");

        return (int) $fila["ambito"];
    }

    /** @return list<string> instancias con una fila de ese registro en la cola */
    private function colaDe(string $tabla, int $id): array
    {
        $st = self::pdo(self::BASE)->query("SELECT DISTINCT instancia FROM sync_cola WHERE tabla = '{$tabla}' AND registro_id = {$id} ORDER BY instancia");

        return array_map("strval", $st->fetchAll(\PDO::FETCH_COLUMN));
    }

    private function valor(string $sql): mixed
    {
        $v = self::pdo(self::BASE)->query($sql)->fetchColumn();

        return $v === false ? null : $v;
    }

    private static function pdo(string $base): \PDO
    {
        $pdo = new \PDO("dblib:host=" . self::$host . ":" . self::$puerto . ";dbname={$base};charset=UTF-8", self::$usuario, self::$clave);
        $pdo->setAttribute(\PDO::ATTR_ERRMODE, \PDO::ERRMODE_EXCEPTION);

        return $pdo;
    }
}
