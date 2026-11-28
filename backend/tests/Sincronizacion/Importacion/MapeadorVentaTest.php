<?php

declare(strict_types=1);

namespace App\Tests\Sincronizacion\Importacion;

use App\Sincronizacion\Legado\Importacion\Mapeador;
use PHPUnit\Framework\TestCase;

final class MapeadorVentaTest extends TestCase
{
    public function testAgenciaDesdeEstacionDelLegado(): void
    {
        $a = (new Mapeador())->agencia([
            "id" => "40", "nombre" => "Agencia Flores", "direccion" => "Petén",
            "agencia_saldo" => "1250.50", "agencia_porciento_bonificacion" => "0.05000000",
            "moneda_sigla" => "gtq", "activo" => "1",
        ]);

        $this->assertSame(40, $a["id"]);
        $this->assertSame(125050, $a["saldo"], "saldo en centavos");
        $this->assertSame("5.00", $a["porcentaje_bonificacion"], "fracción → porcentaje");
        $this->assertSame("GTQ", $a["moneda"]);
        $this->assertSame("estacion-40", $a["legacy_id"]);
    }

    public function testPorcentajeYaExpresadoEnPorcentaje(): void
    {
        $a = (new Mapeador())->agencia(["id" => 1, "nombre" => "X", "agencia_porciento_bonificacion" => "7.5", "agencia_saldo" => null]);

        $this->assertSame("7.50", $a["porcentaje_bonificacion"]);
        $this->assertSame(0, $a["saldo"]);
        $this->assertSame("GTQ", $a["moneda"]);
    }

    public function testClienteLlevaDocumentoYNacionalidad(): void
    {
        $c = (new Mapeador())->cliente(["id" => 9, "nombre" => "Ana", "dpi" => "1234567890101", "tipo_documento_id" => "2", "nacionalidad_id" => "0"]);

        $this->assertSame("1234567890101", $c["numero_documento"]);
        $this->assertSame(2, $c["tipo_documento_id"]);
        $this->assertNull($c["nacionalidad_id"]);
    }

    public function testPrecompraAnuladaDeLaPaginaVieja(): void
    {
        $precompra = ["pagina_web_reserva_id" => "88123", "estado_id" => "4", "creacion_tipo" => "1", "fg_uuid" => null, "fg_dte" => null];

        $this->assertTrue(Mapeador::precompraAnulada($precompra));
        $this->assertFalse(Mapeador::precompraAnulada(["estado_id" => "1"] + $precompra), "viva: todavía puede pagarse");
        $this->assertFalse(Mapeador::precompraAnulada(["fg_uuid" => "ABC-123", "fg_dte" => "991"] + $precompra), "con factura: se vendió");
        $this->assertFalse(Mapeador::precompraAnulada(["pagina_web_reserva_id" => null] + $precompra), "anulada en taquilla");
        $this->assertFalse(Mapeador::precompraAnulada(["creacion_tipo" => (string) Mapeador::TIPO_ESTACION_AGENCIA] + $precompra), "anulada en agencia");
    }

    public function testBoletoConVoucherDelLegado(): void
    {
        $this->assertTrue(\App\Sincronizacion\Legado\Importacion\Mapeador::esVoucher(["voucher_estacion_id" => "15"]));
        $this->assertTrue(\App\Sincronizacion\Legado\Importacion\Mapeador::esVoucher(["voucher_internet_id" => 3, "voucher_agencia_id" => null]));
        $this->assertFalse(\App\Sincronizacion\Legado\Importacion\Mapeador::esVoucher(["voucher_estacion_id" => null, "voucher_agencia_id" => null, "voucher_internet_id" => null]));
        $this->assertFalse(\App\Sincronizacion\Legado\Importacion\Mapeador::esVoucher([]));
    }
}
