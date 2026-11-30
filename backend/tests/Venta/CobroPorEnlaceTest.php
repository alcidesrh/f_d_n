<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\Empresa;
use App\Entity\EnlaceCobro;
use App\Entity\Enum\EstadoFacturacion;
use App\Entity\PagoEnlace;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\Enlace\SolicitudCobro;
use App\Venta\Pago\Enlace\TitularFactura;
use App\Venta\Pago\Enlace\Vigencia;
use Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Reglas puras de los cobros por enlace (ADR-077): vigencia, lo que escribe quien paga, titular y estado. */
final class CobroPorEnlaceTest extends TestCase
{
    public static function vigencias(): iterable
    {
        yield "1 hora" => [1, "horas", "2026-11-29 10:15:00", "2026-11-29 11:15:00", "1 hora"];
        yield "30 minutos" => [30, "minutos", "2026-11-29 23:50:00", "2026-11-30 00:20:00", "30 minutos"];
        yield "2 días" => [2, "dias", "2026-11-29 10:00:00", "2026-12-01 10:00:00", "2 días"];
        yield "1 mes" => [1, "meses", "2026-11-29 10:00:00", "2026-12-29 10:00:00", "1 mes"];
        yield "31 de enero + 1 mes = fin de febrero" => [1, "meses", "2026-01-31 08:00:00", "2026-02-28 08:00:00", "1 mes"];
        yield "año bisiesto" => [1, "meses", "2028-01-31 08:00:00", "2028-02-29 08:00:00", "1 mes"];
        yield "cruza el año" => [3, "meses", "2026-11-30 08:00:00", "2027-02-28 08:00:00", "3 meses"];
        yield "12 meses" => [12, "meses", "2026-11-29 08:00:00", "2027-11-29 08:00:00", "12 meses"];
        yield "texto numérico" => ["5", "horas", "2026-11-29 08:00:00", "2026-11-29 13:00:00", "5 horas"];
    }

    #[DataProvider("vigencias")]
    public function testVigenciaCalculaElVencimiento(int|string $cantidad, string $unidad, string $desde, string $esperado, string $texto): void
    {
        $v = Vigencia::de($cantidad, $unidad);

        $this->assertSame($esperado, $v->expira(new \DateTimeImmutable($desde))->format("Y-m-d H:i:s"));
        $this->assertSame($texto, $v->texto());
    }

    public static function vigenciasInvalidas(): iterable
    {
        yield "cero" => [0, "horas", "vigencia_cantidad"];
        yield "negativo" => [-1, "dias", "vigencia_cantidad"];
        yield "decimal" => ["1.5", "horas", "vigencia_cantidad"];
        yield "vacío" => ["", "horas", "vigencia_cantidad"];
        yield "unidad desconocida" => [1, "semanas", "vigencia_unidad"];
        yield "13 meses" => [13, "meses", "vigencia_maxima"];
        yield "400 días" => [400, "dias", "vigencia_maxima"];
        yield "enorme" => [PHP_INT_MAX, "minutos", "vigencia_maxima"];
    }

    #[DataProvider("vigenciasInvalidas")]
    public function testVigenciaRechazaLoQueNoSirve(mixed $cantidad, string $unidad, string $codigo): void
    {
        try {
            Vigencia::de($cantidad, $unidad);
            $this->fail("Debió rechazar la vigencia");
        } catch (VentaRechazada $e) {
            $this->assertSame($codigo, $e->codigo);
        }
    }

    public function testSolicitudLeeElMontoEnCentavos(): void
    {
        $s = SolicitudCobro::desdeArray(["monto" => "1,250.5", "concepto" => " Anticipo ", "nombre" => "Ana", "correo" => "Ana@Example.com"]);

        $this->assertSame("125050", $s->monto->getAmount());
        $this->assertSame("Anticipo", $s->concepto);
        $this->assertSame("ana@example.com", $s->correo);
        $this->assertNull($s->apellido);
        $this->assertSame("100", SolicitudCobro::desdeArray(["monto" => 1, "concepto" => "x", "nombre" => "A", "correo" => "a@b.co"])->monto->getAmount());
    }

    public static function solicitudesInvalidas(): iterable
    {
        $bien = ["monto" => "10", "concepto" => "Pago", "nombre" => "Ana", "correo" => "ana@example.com"];
        yield "sin monto" => [[...$bien, "monto" => ""], "cobro_monto"];
        yield "tres decimales" => [[...$bien, "monto" => "10.505"], "cobro_monto"];
        yield "negativo" => [[...$bien, "monto" => "-5"], "cobro_monto"];
        yield "menos de Q 1" => [[...$bien, "monto" => "0.99"], "cobro_monto"];
        yield "un millón" => [[...$bien, "monto" => "1000000"], "cobro_monto"];
        yield "sin concepto" => [[...$bien, "concepto" => "  "], "cobro_concepto"];
        yield "sin nombre" => [[...$bien, "nombre" => ""], "cobro_nombre"];
        yield "correo malo" => [[...$bien, "correo" => "ana@"], "cobro_correo"];
    }

    #[DataProvider("solicitudesInvalidas")]
    public function testSolicitudRechazaLoQueNoSirve(array $datos, string $codigo): void
    {
        try {
            SolicitudCobro::desdeArray($datos);
            $this->fail("Debió rechazar la solicitud");
        } catch (VentaRechazada $e) {
            $this->assertSame($codigo, $e->codigo);
        }
    }

    public function testTitularPorDefectoEsConsumidorFinal(): void
    {
        $this->assertSame(["nit" => "CF", "nombre" => "Consumidor final", "correo" => null], TitularFactura::desdeArray([])->toArray());
        $this->assertSame(TitularFactura::consumidorFinal()->toArray(), TitularFactura::desdeArray(["nit" => "cf", "nombre" => ""])->toArray());

        $con = TitularFactura::desdeArray(["nit" => "576937-k", "nombre" => "Empresa X", "correo" => "Facturas@X.com"]);
        $this->assertSame("576937K", $con->nit);
        $this->assertSame("facturas@x.com", $con->correo);
        $this->assertSame("RAZÓN SOCIAL", $con->conNombre("RAZÓN SOCIAL")->nombre);
    }

    public static function titularesInvalidos(): iterable
    {
        yield "dígito verificador" => [["nit" => "1234567-1", "nombre" => "X"], "factura_nit"];
        yield "NIT sin nombre" => [["nit" => "576937K"], "factura_nombre"];
        yield "correo malo" => [["nit" => "CF", "correo" => "x@"], "factura_correo"];
    }

    #[DataProvider("titularesInvalidos")]
    public function testTitularRechazaLoQueNoSirve(array $datos, string $codigo): void
    {
        try {
            TitularFactura::desdeArray($datos);
            $this->fail("Debió rechazar el titular");
        } catch (VentaRechazada $e) {
            $this->assertSame($codigo, $e->codigo);
        }
    }

    public function testEstadoDelEnlace(): void
    {
        $creado = new \DateTimeImmutable("2026-11-29 10:00:00");
        $enlace = new EnlaceCobro(new Empresa(), $creado, $creado->modify("+1 hour"), "1 hora", null, null);

        $this->assertSame(EnlaceCobro::ESTADO_VIGENTE, $enlace->estado($creado->modify("+59 minutes")));
        $this->assertSame(EnlaceCobro::ESTADO_VENCIDO, $enlace->estado($creado->modify("+1 hour")));
        $this->assertFalse($enlace->isFacturar());

        $enlace->anular(null, $creado->modify("+5 minutes"));
        $this->assertSame(EnlaceCobro::ESTADO_ANULADO, $enlace->estado($creado->modify("+10 minutes")));
    }

    public function testPagadoGanaYDejaLaFacturaPendiente(): void
    {
        $creado = new \DateTimeImmutable("2026-11-29 10:00:00");
        $sin = new EnlaceCobro(new Empresa(), $creado, $creado->modify("+1 hour"), "1 hora", null, null);
        $con = new EnlaceCobro(new Empresa(), $creado, $creado->modify("+1 hour"), "1 hora", null, TitularFactura::consumidorFinal()->toArray());

        foreach ([$sin, $con] as $enlace) {
            $enlace->pagar(new PagoEnlace($enlace, Money::GTQ(1000), "Pago", "Ana", null, "ana@example.com", null, "visa", "1111"));
            $this->assertSame(EnlaceCobro::ESTADO_PAGADO, $enlace->estado($creado->modify("+2 hours")), "pagado aunque ya venció");
        }
        $this->assertSame(EstadoFacturacion::NO_APLICA, $sin->getEstadoFacturacion());
        $this->assertSame(EstadoFacturacion::PENDIENTE, $con->getEstadoFacturacion());
        $this->assertNotEquals($sin->getToken(), $con->getToken());
    }
}
