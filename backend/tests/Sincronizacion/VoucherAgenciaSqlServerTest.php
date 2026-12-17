<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion;

use App\Sincronizacion\Legado\ConexionLegado;
use App\Sincronizacion\Legado\Importacion\SondaLegado;
use App\Sincronizacion\Legado\InstaladorLegado;
use App\Sincronizacion\Nuevo\BoletoParaLegado;
use App\Sincronizacion\Nuevo\EscritorLegado;
use App\Sincronizacion\Nuevo\Traduccion;
use App\Venta\Excepcion\SaldoInsuficiente;
use App\Venta\Excepcion\VentaRechazada;
use Doctrine\DBAL\Connection;
use PHPUnit\Framework\TestCase;

/**
 * Lo que vende una agencia se cobra en el legado como él lo hace (ADR-087):
 * un voucher por boleto, descontado del saldo o de la bonificación de la
 * agencia, y devuelto al anular. Contra un SQL Server de pruebas con un
 * legado mínimo de juguete (las columnas que FDN escribe).
 *
 * Se salta si no hay un SQL Server de pruebas; cómo levantar uno en
 * `LegadoSqlServerTest`. Crea y borra la base `fdn_prueba_voucher`: nunca
 * contra el servidor del legado.
 */
final class VoucherAgenciaSqlServerTest extends TestCase
{
    private const BASE = "fdn_prueba_voucher";
    private const AGENCIA = 180;
    private const VENDEDOR = 404;

    private static string $host;
    private static string $puerto;
    private static string $usuario;
    private static string $clave;

    private EscritorLegado $escritor;
    private int $salida;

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
        self::borrarBase();
        self::pdo("master")->exec("CREATE DATABASE " . self::BASE);
        self::pdo("master")->exec("ALTER DATABASE " . self::BASE . " SET COMPATIBILITY_LEVEL = 110");
        $base = self::pdo(self::BASE);
        foreach ([
            "CREATE TABLE salida (id BIGINT IDENTITY PRIMARY KEY, estado_id INT NULL, tipo_bus_id BIGINT NULL, itinerario_id BIGINT NULL, fecha DATETIME2 NULL, empresa_id BIGINT NULL)",
            "CREATE TABLE bus_tipo (id BIGINT PRIMARY KEY, clase_id BIGINT NULL)",
            "CREATE TABLE itineario (id BIGINT PRIMARY KEY, tipo_bus_id BIGINT NULL)",
            "CREATE TABLE bus_asiento (id BIGINT IDENTITY PRIMARY KEY, tipoBus_id BIGINT NOT NULL, numero INT NOT NULL, clase_id BIGINT NULL)",
            "CREATE TABLE tarifas_boleto (id BIGINT IDENTITY PRIMARY KEY, estacion_origen_id BIGINT, estacion_destino_id BIGINT, clase_asiento_id BIGINT, clase_bus_id BIGINT,
                horaInicialSalida TIME NULL, horaFinalSalida TIME NULL, fechaEfectividad DATETIME2 NOT NULL)",
            "CREATE TABLE reservacion (id BIGINT IDENTITY PRIMARY KEY, salida_id BIGINT, asiento_bus_id BIGINT, estado_id INT)",
            "CREATE TABLE tipo_cambio (id INT IDENTITY PRIMARY KEY, moneda_id INT NOT NULL, fecha DATETIME2 NOT NULL)",
            "CREATE TABLE custom_user (id BIGINT PRIMARY KEY)",
            "CREATE TABLE estacion (id BIGINT PRIMARY KEY, tipoEstacion_id INT NOT NULL, agencia_saldo NUMERIC(7, 2) NULL, agencia_bonificacion NUMERIC(7, 2) NULL)",
            // Como en el legado (INFORMATION_SCHEMA, 2026-12-14).
            "CREATE TABLE boleto_voucher_agencia (id BIGINT IDENTITY PRIMARY KEY, empresa_id BIGINT NOT NULL, moneda_id INT NOT NULL, tipo_cambio_id INT NOT NULL,
                usuario_id BIGINT NOT NULL, estacion_id BIGINT NOT NULL, bono BIT NOT NULL, importeTotal NUMERIC(10, 2) NOT NULL, fecha DATETIME2 NOT NULL,
                referenciaExterna NVARCHAR(20) NULL, usuario_anulacion_id BIGINT NULL, fecha_anulacion DATETIME2 NULL)",
            "CREATE TABLE factura_generada (id BIGINT IDENTITY PRIMARY KEY, fecha_anulacion DATETIME NULL)",
            "CREATE TABLE boleto (id BIGINT IDENTITY PRIMARY KEY, identificador_web NVARCHAR(100) NULL, asiento_bus_id BIGINT NULL, revendidoEnEstacion BIT NULL,
                revendidoEnCamino BIT NULL, reasignado_id BIGINT NULL, cliente_documento BIGINT NULL, cliente_boleto BIGINT NULL, salida_id BIGINT NULL,
                tipo_pago_id SMALLINT NULL, estacion_origen_id BIGINT NULL, estacion_destino_id BIGINT NULL, tipo_documento_id INT NULL,
                precioCalculadoMonedaBase NUMERIC(10, 2) NULL, precioCalculado NUMERIC(10, 2) NULL, moneda_id INT NULL, tarifa_id BIGINT NULL,
                tipo_cambio_id INT NULL, estado_id INT NULL, observacion NVARCHAR(255) NULL, estacion_creacion_id BIGINT NULL, fecha_creacion DATETIME2 NULL,
                usuario_creacion_id BIGINT NULL, fecha_actualizacion DATETIME2 NULL, usuario_actualizacion_id BIGINT NULL, factura_generada_id BIGINT NULL,
                voucher_agencia_id BIGINT NULL, pagina_web_reserva_id BIGINT NULL)",
            "CREATE TABLE boleto_bitacora (id BIGINT IDENTITY PRIMARY KEY, boleto_id BIGINT NOT NULL, fecha DATETIME2 NOT NULL, estado_id INT NULL, usuario_id BIGINT NULL, descripcion NVARCHAR(255) NULL)",
            "CREATE TABLE cliente (id BIGINT IDENTITY PRIMARY KEY, nombre NVARCHAR(100) NULL)",
            "CREATE TABLE encomienda (id BIGINT IDENTITY PRIMARY KEY, identificador_web NVARCHAR(100) NULL)",
            "CREATE TABLE encomienda_bitacora (id BIGINT IDENTITY PRIMARY KEY, encomienda_id BIGINT NOT NULL, estado_id INT NULL)",
            "INSERT INTO bus_tipo (id, clase_id) VALUES (1, 1)",
            "INSERT INTO tipo_cambio (moneda_id, fecha) VALUES (1, '2026-01-01')",
            "INSERT INTO custom_user (id) VALUES (" . self::VENDEDOR . ")",
            "INSERT INTO estacion (id, tipoEstacion_id, agencia_saldo, agencia_bonificacion) VALUES (1, 1, NULL, NULL), (" . self::AGENCIA . ", 4, 0, 0)",
        ] as $sql) {
            $base->exec($sql);
        }
        for ($n = 1; $n <= 10; $n++) {
            $base->exec("INSERT INTO bus_asiento (tipoBus_id, numero, clase_id) VALUES (1, {$n}, 1)");
        }
        (new InstaladorLegado(self::conexion(), "https://fdn.prueba/", "clave-de-prueba"))->instalar();
    }

    public static function tearDownAfterClass(): void
    {
        if (isset(self::$host)) {
            self::borrarBase();
        }
    }

    protected function setUp(): void
    {
        $this->escritor = new class (self::conexion(), $this->createStub(Connection::class)) extends EscritorLegado {
            // Los clientes son de la base de aquí: la prueba no la tiene.
            public function cliente(int $id): int
            {
                return 1;
            }
        };
        self::pdo(self::BASE)->exec("INSERT INTO salida (estado_id, tipo_bus_id, fecha, empresa_id) VALUES (1, 1, '2026-12-20 21:00', 7)");
        $this->salida = (int) self::pdo(self::BASE)->query("SELECT MAX(id) FROM salida")->fetchColumn();
    }

    public function testCobraDelSaldoConUnVoucherPorBoleto(): void
    {
        $this->saldoAgencia("1850.00", "0.50");
        $ids = $this->escritor->ocupar([$this->boleto("a", 1, 25000), $this->boleto("b", 2, 30000)]);

        $this->assertSame(["1300.00", "0.50"], $this->saldoAlla());
        foreach (["a" => "250.00", "b" => "300.00"] as $clave => $importe) {
            $b = $this->fila("SELECT b.tipo_documento_id, b.tipo_pago_id, b.estacion_creacion_id, b.usuario_creacion_id,
                                     v.empresa_id, v.moneda_id, v.tipo_cambio_id, v.usuario_id, v.estacion_id, CAST(v.bono AS INT) AS bono,
                                     CAST(v.importeTotal AS VARCHAR(20)) AS importe, v.fecha_anulacion
                                FROM boleto b JOIN boleto_voucher_agencia v ON v.id = b.voucher_agencia_id WHERE b.id = {$ids[$clave]}");
            $this->assertSame(
                [5, 1, self::AGENCIA, self::VENDEDOR, 7, 1, 1, self::VENDEDOR, self::AGENCIA, 0, $importe, null],
                [(int) $b["tipo_documento_id"], (int) $b["tipo_pago_id"], (int) $b["estacion_creacion_id"], (int) $b["usuario_creacion_id"],
                 (int) $b["empresa_id"], (int) $b["moneda_id"], (int) $b["tipo_cambio_id"], (int) $b["usuario_id"], (int) $b["estacion_id"],
                 (int) $b["bono"], $b["importe"], $b["fecha_anulacion"]],
                $clave,
            );
        }
    }

    public function testSiNoAlcanzaNoQuedaNadaAlla(): void
    {
        $this->saldoAgencia("300.00", "0.50");
        $boletos = (int) $this->valor("SELECT COUNT(*) FROM boleto");
        $vouchers = (int) $this->valor("SELECT COUNT(*) FROM boleto_voucher_agencia");
        try {
            $this->escritor->ocupar([$this->boleto("c", 3, 25000), $this->boleto("d", 4, 25000)]);
            $this->fail("vendió sin saldo");
        } catch (SaldoInsuficiente $e) {
            $this->assertSame(30050, $e->detalle["saldo"]);
            $this->assertSame(50000, $e->detalle["total"]);
        }
        $this->assertSame(["300.00", "0.50"], $this->saldoAlla());
        $this->assertSame($boletos, (int) $this->valor("SELECT COUNT(*) FROM boleto"));
        $this->assertSame($vouchers, (int) $this->valor("SELECT COUNT(*) FROM boleto_voucher_agencia"));
        // Y el asiento sigue libre.
        $this->escritor->ocupar([$this->boleto("c2", 3, 25000)]);
        $this->assertSame(["50.00", "0.50"], $this->saldoAlla());
    }

    public function testLaBonificacionSiElSaldoNoAlcanzaYAlAnularVuelveAEllaUnaSolaVez(): void
    {
        $this->saldoAgencia("50.00", "300.00");
        $id = $this->escritor->ocupar([$this->boleto("e", 5, 25000)])["e"];
        $this->assertSame(["50.00", "50.00"], $this->saldoAlla());
        $this->assertSame(1, (int) $this->valor("SELECT CAST(v.bono AS INT) FROM boleto b JOIN boleto_voucher_agencia v ON v.id = b.voucher_agencia_id WHERE b.id = {$id}"));

        $anular = Traduccion::estadoBoleto(\App\Entity\Enum\EstadoBoletoAsiento::ANULADO);
        $this->escritor->cambiarEstado((string) $id, $anular, null, "Cambio en FDN: Anulado.", 25000);
        $this->assertSame(["50.00", "300.00"], $this->saldoAlla());
        $this->assertNotNull($this->valor("SELECT v.fecha_anulacion FROM boleto b JOIN boleto_voucher_agencia v ON v.id = b.voucher_agencia_id WHERE b.id = {$id}"));
        $this->assertSame($anular, (int) $this->valor("SELECT estado_id FROM boleto WHERE id = {$id}"));

        // Repetido (el ciclo reintenta): no devuelve otra vez.
        $this->escritor->cambiarEstado((string) $id, $anular, null, "Cambio en FDN: Anulado.", 25000);
        $this->assertSame(["50.00", "300.00"], $this->saldoAlla());
    }

    public function testLaReasignacionNoCobraYAlAnularlaSeDevuelveLoDeAqui(): void
    {
        $this->saldoAgencia("1000.00", "0.00");
        $original = $this->escritor->ocupar([$this->boleto("f", 6, 25000)])["f"];
        $reasignado = $this->escritor->ocupar([$this->boleto("g", 7, 25000, reasignadoDe: (string) $original)], [(string) $original])["g"];
        $this->assertSame(["750.00", "0.00"], $this->saldoAlla(), "la reasignación no cobra otra vez");
        $this->assertSame("0.00", $this->valor("SELECT CAST(v.importeTotal AS VARCHAR(20)) FROM boleto b JOIN boleto_voucher_agencia v ON v.id = b.voucher_agencia_id WHERE b.id = {$reasignado}"));

        // Aquí se devolvió su precio: allá también, aunque su voucher sea de cero.
        $this->escritor->cambiarEstado((string) $reasignado, 4, null, "Cambio en FDN: Anulado.", 25000);
        $this->assertSame(["1000.00", "0.00"], $this->saldoAlla());
    }

    public function testSinFdnQueLoConfirmeSeDevuelveElImporteDelVoucher(): void
    {
        $this->saldoAgencia("1000.00", "0.00");
        $id = $this->escritor->ocupar([$this->boleto("h", 8, 25000)])["h"];
        // «Venta no confirmada en FDN»: el boleto no existe aquí.
        $this->escritor->cambiarEstado((string) $id, 4, null, "Venta no confirmada en FDN.");
        $this->assertSame(["1000.00", "0.00"], $this->saldoAlla());
    }

    public function testLoQueNoEsDeAgenciaNoLlevaVoucher(): void
    {
        $this->saldoAgencia("1000.00", "0.00");
        $id = $this->escritor->ocupar([$this->boleto("i", 9, 0, agencia: null, tipoDocumento: Traduccion::DOCUMENTO_CORTESIA)])["i"];
        $this->assertNull($this->valor("SELECT voucher_agencia_id FROM boleto WHERE id = {$id}"));
        $this->escritor->cambiarEstado((string) $id, 4, null, "Cambio en FDN: Anulado.", 0);
        $this->assertSame(["1000.00", "0.00"], $this->saldoAlla());
    }

    public function testUnVendedorSinUsuarioAllaNoCobra(): void
    {
        $this->saldoAgencia("1000.00", "0.00");
        try {
            $this->escritor->ocupar([$this->boleto("j", 10, 25000, usuario: 1000000000)]);
            $this->fail("cobró sin usuario del legado");
        } catch (VentaRechazada $e) {
            $this->assertSame("usuario_sin_legado", $e->codigo);
        }
        $this->assertSame(["1000.00", "0.00"], $this->saldoAlla());
    }

    private function boleto(string $clave, int $asiento, int $precio, ?string $reasignadoDe = null, ?int $agencia = self::AGENCIA, int $tipoDocumento = Traduccion::DOCUMENTO_VOUCHER_AGENCIA, int $usuario = self::VENDEDOR): BoletoParaLegado
    {
        return new BoletoParaLegado(
            clave: $clave,
            salidaLegado: $this->salida,
            asiento: $asiento,
            origen: 1,
            destino: 3,
            pasajero: 1,
            comprador: 1,
            estado: 1,
            precio: $precio,
            tipoDocumento: $tipoDocumento,
            tipoPago: $agencia === null ? null : Traduccion::TIPO_PAGO_EFECTIVO,
            moneda: 1,
            estacion: $agencia ?? 1,
            usuario: $usuario,
            observacion: null,
            reasignadoDe: $reasignadoDe,
            agencia: $agencia,
        );
    }

    private function saldoAgencia(string $saldo, string $bono): void
    {
        self::pdo(self::BASE)->exec("UPDATE estacion SET agencia_saldo = {$saldo}, agencia_bonificacion = {$bono} WHERE id = " . self::AGENCIA);
    }

    /** @return array{string, string} saldo y bonificación de la agencia allá */
    private function saldoAlla(): array
    {
        $f = $this->fila("SELECT CAST(agencia_saldo AS VARCHAR(20)) AS s, CAST(agencia_bonificacion AS VARCHAR(20)) AS b FROM estacion WHERE id = " . self::AGENCIA);

        return [(string) $f["s"], (string) $f["b"]];
    }

    /** @return array<string, mixed> */
    private function fila(string $sql): array
    {
        $f = self::pdo(self::BASE)->query($sql)->fetch(\PDO::FETCH_ASSOC);
        self::assertIsArray($f, $sql);

        return $f;
    }

    private function valor(string $sql): mixed
    {
        $v = self::pdo(self::BASE)->query($sql)->fetchColumn();

        return $v === false ? null : $v;
    }

    private static function conexion(): ConexionLegado
    {
        return new ConexionLegado(
            new SondaLegado(self::$host, (int) self::$puerto, self::BASE, self::$usuario, self::$clave),
            self::$host, self::$puerto, self::BASE, self::$usuario, self::$clave,
            instancia: "vps",
        );
    }

    private static function borrarBase(): void
    {
        self::pdo("master")->exec("IF DB_ID('" . self::BASE . "') IS NOT NULL BEGIN ALTER DATABASE " . self::BASE . " SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE " . self::BASE . "; END");
    }

    private static function pdo(string $base): \PDO
    {
        $pdo = new \PDO("dblib:host=" . self::$host . ":" . self::$puerto . ";dbname={$base};charset=UTF-8", self::$usuario, self::$clave);
        $pdo->setAttribute(\PDO::ATTR_ERRMODE, \PDO::ERRMODE_EXCEPTION);
        $pdo->exec(ConexionLegado::OPCIONES_SESION);

        return $pdo;
    }
}
