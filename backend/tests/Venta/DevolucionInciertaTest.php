<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\Enum\EstadoReembolso;
use App\Entity\Enum\TipoDevolucion;
use App\Entity\ReembolsoPago;
use App\Entity\Usuario;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\Transacciones\DevolucionIncierta;
use App\Venta\Pago\Transacciones\EstadoTransaccion;
use App\Venta\Pago\Transacciones\TransaccionPasarela;
use Money\Money;
use PHPUnit\Framework\TestCase;

/**
 * Devoluciones sin respuesta (ADR-075): el cruce con las relacionadas del
 * cobro y la marca «no salió». Filas en memoria.
 */
final class DevolucionInciertaTest extends TestCase
{
    private const SIN_RESPUESTA = "La pasarela no respondió: revise las relacionadas de la transacción antes de volver a intentarlo.";

    public function testLaRelacionadaPorElMismoMontoLaConfirma(): void
    {
        $fila = self::incierta(Money::GTQ(5000), "10:00");

        $confirmadas = DevolucionIncierta::confirmar([$fila], self::cobro([self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "10:00:04")]));

        self::assertSame([$fila], $confirmadas);
        self::assertSame(EstadoReembolso::APROBADO, $fila->getEstado());
        self::assertSame("R1", $fila->getReferencia());
        self::assertSame(TipoDevolucion::REEMBOLSO, $fila->getTipo());
        self::assertNull($fila->getResueltoPor());
        self::assertNotNull($fila->getResuelto());
        self::assertStringContainsString("R1", (string) $fila->getResolucion());
        // Por qué quedó incierta no se pierde, y sigue contando en el tope.
        self::assertSame(self::SIN_RESPUESTA, $fila->getMensaje());
        self::assertTrue($fila->getEstado()->cuenta());
    }

    public function testElTipoLoDiceLaRelacionada(): void
    {
        // Se pidió anular el total; el lote ya había cerrado y salió como reembolso.
        $reembolsada = self::incierta(Money::GTQ(25000), "10:00", TipoDevolucion::ANULACION);
        DevolucionIncierta::confirmar([$reembolsada], self::cobro([self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(25000), "10:00:05")]));
        self::assertSame(TipoDevolucion::REEMBOLSO, $reembolsada->getTipo());

        // Una anulación devuelve todo el cobro, aunque la pasarela no diga el monto.
        $anulada = self::incierta(Money::GTQ(25000), "10:00", TipoDevolucion::ANULACION);
        DevolucionIncierta::confirmar([$anulada], self::cobro([self::relacionada("A1", EstadoTransaccion::ANULACION, null, "10:00:05")]));
        self::assertSame(EstadoReembolso::APROBADO, $anulada->getEstado());
        self::assertSame(TipoDevolucion::ANULACION, $anulada->getTipo());
        self::assertSame("A1", $anulada->getReferencia());

        // Un reembolso sin monto no prueba nada.
        $parcial = self::incierta(Money::GTQ(5000), "10:00");
        self::assertSame([], DevolucionIncierta::confirmar([$parcial], self::cobro([self::relacionada("R1", EstadoTransaccion::REEMBOLSO, null, "10:00:05")])));
    }

    public function testNoConfirmaConLoQueNoPuedeSerSuyo(): void
    {
        $casos = [
            "otro monto" => self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(4999), "10:01"),
            "otra moneda" => self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::USD(5000), "10:01"),
            "rechazada" => self::relacionada("R1", EstadoTransaccion::RECHAZADA, Money::GTQ(5000), "10:01"),
            "sin fecha" => self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), null),
            "de antes de pedirla" => self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "09:58:59"),
        ];
        foreach ($casos as $caso => $relacionada) {
            $fila = self::incierta(Money::GTQ(5000), "10:00");
            self::assertSame([], DevolucionIncierta::confirmar([$fila], self::cobro([$relacionada])), $caso);
            self::assertSame(EstadoReembolso::INCIERTO, $fila->getEstado(), $caso);
        }

        // Un minuto de margen entre los relojes.
        $fila = self::incierta(Money::GTQ(5000), "10:00");
        DevolucionIncierta::confirmar([$fila], self::cobro([self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "09:59:30")]));
        self::assertSame(EstadoReembolso::APROBADO, $fila->getEstado());
    }

    public function testUnaRelacionadaQueYaEsDeOtraFilaNoCuenta(): void
    {
        $aprobada = self::fila(Money::GTQ(5000), "09:00");
        $aprobada->cerrar(EstadoReembolso::APROBADO, TipoDevolucion::REEMBOLSO, "R1");
        $incierta = self::incierta(Money::GTQ(5000), "09:00:01");

        self::assertSame([], DevolucionIncierta::confirmar([$incierta, $aprobada], self::cobro([self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "09:00:03")])));
        self::assertSame(EstadoReembolso::INCIERTO, $incierta->getEstado());
    }

    public function testDosDelMismoMontoSeRepartenPorLaHora(): void
    {
        $primera = self::incierta(Money::GTQ(5000), "10:00");
        $segunda = self::incierta(Money::GTQ(5000), "10:05");

        // Solo salió una, justo después de pedir la segunda.
        $confirmadas = DevolucionIncierta::confirmar([$segunda, $primera], self::cobro([self::relacionada("R2", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "10:05:03")]));
        self::assertSame([$segunda], $confirmadas);
        self::assertSame(EstadoReembolso::INCIERTO, $primera->getEstado());

        // Salieron las dos: cada una con la suya.
        $primera = self::incierta(Money::GTQ(5000), "10:00");
        $segunda = self::incierta(Money::GTQ(5000), "10:05");
        DevolucionIncierta::confirmar([$segunda, $primera], self::cobro([
            self::relacionada("R2", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "10:05:03"),
            self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "10:00:02"),
        ]));
        self::assertSame("R1", $primera->getReferencia());
        self::assertSame("R2", $segunda->getReferencia());
    }

    public function testNoSalioSePuedeMarcarPasadaLaEsperaYConMotivo(): void
    {
        $fila = self::incierta(Money::GTQ(5000), "10:00");
        self::assertSame("2026-11-29 10:30", DevolucionIncierta::marcableDesde($fila)->format("Y-m-d H:i"));

        self::assertSame("devolucion_reciente", DevolucionIncierta::impedimento($fila, "No aparece en Cybersource", self::hora("10:29:59"))?->codigo);
        self::assertSame("motivo_requerido", DevolucionIncierta::impedimento($fila, "  no  ", self::hora("10:30"))?->codigo);
        self::assertNull(DevolucionIncierta::impedimento($fila, "No aparece en Cybersource", self::hora("10:30")));

        $aprobada = self::fila(Money::GTQ(5000), "10:00");
        $aprobada->cerrar(EstadoReembolso::APROBADO, TipoDevolucion::REEMBOLSO, "R1");
        self::assertSame("devolucion_resuelta", DevolucionIncierta::impedimento($aprobada, "No aparece en Cybersource", self::hora("11:00"))?->codigo);
        self::assertSame("devolucion_resuelta", DevolucionIncierta::impedimento(self::fila(Money::GTQ(5000), "10:00"), "No aparece en Cybersource", self::hora("11:00"))?->codigo);
    }

    public function testNoSalioQuedaRechazadaConQuienYPorQue(): void
    {
        $fila = self::incierta(Money::GTQ(5000), "10:00");
        $usuario = (new Usuario())->setUsername("supervisora");

        DevolucionIncierta::marcarNoSalio([$fila], $fila, self::cobro([]), $usuario, "  No aparece en Cybersource ni en el Business Center ", self::hora("10:45"));

        self::assertSame(EstadoReembolso::RECHAZADO, $fila->getEstado());
        self::assertFalse($fila->getEstado()->cuenta(), "ya no cuenta en el tope");
        self::assertSame($usuario, $fila->getResueltoPor());
        self::assertSame("No aparece en Cybersource ni en el Business Center", $fila->getResolucion());
        self::assertNotNull($fila->getResuelto());
        self::assertNull($fila->getReferencia());
        self::assertSame(self::SIN_RESPUESTA, $fila->getMensaje());
    }

    public function testNoSalioNoSeMarcaSiLaPasarelaLaMuestra(): void
    {
        $fila = self::incierta(Money::GTQ(5000), "10:00");
        $otra = self::incierta(Money::GTQ(2500), "10:10");
        $cobro = self::cobro([
            self::relacionada("R1", EstadoTransaccion::REEMBOLSO, Money::GTQ(5000), "10:00:03"),
            self::relacionada("R2", EstadoTransaccion::REEMBOLSO, Money::GTQ(2500), "10:10:03"),
        ]);

        DevolucionIncierta::marcarNoSalio([$otra, $fila], $fila, $cobro, (new Usuario())->setUsername("supervisora"), "No aparece en Cybersource", self::hora("10:45"));

        self::assertSame(EstadoReembolso::APROBADO, $fila->getEstado());
        self::assertNull($fila->getResueltoPor());
        self::assertSame("R1", $fila->getReferencia());
        // La otra también salió: queda confirmada de paso.
        self::assertSame(EstadoReembolso::APROBADO, $otra->getEstado());
    }

    public function testNoSalioAntesDeTiempoNoCambiaNada(): void
    {
        $fila = self::incierta(Money::GTQ(5000), "10:00");

        try {
            DevolucionIncierta::marcarNoSalio([$fila], $fila, self::cobro([]), (new Usuario())->setUsername("supervisora"), "No aparece en Cybersource", self::hora("10:10"));
            self::fail("Debió pedir que espere");
        } catch (VentaRechazada $e) {
            self::assertSame("devolucion_reciente", $e->codigo);
            self::assertStringContainsString("10:30", $e->getMessage());
        }
        self::assertSame(EstadoReembolso::INCIERTO, $fila->getEstado());
        self::assertNull($fila->getResuelto());
    }

    public function testSoloSeResuelveLoQueQuedoSinRespuesta(): void
    {
        $aprobada = self::fila(Money::GTQ(5000), "10:00");
        $aprobada->cerrar(EstadoReembolso::APROBADO, TipoDevolucion::REEMBOLSO, "R1");
        try {
            $aprobada->resolver(EstadoReembolso::RECHAZADO, "No salió");
            self::fail("Una aprobada no se resuelve");
        } catch (\LogicException) {
        }

        // Ni se cierra dos veces, ni una incierta vuelve a «enviado».
        $incierta = self::incierta(Money::GTQ(5000), "10:00");
        $this->expectException(\LogicException::class);
        $incierta->cerrar(EstadoReembolso::APROBADO, TipoDevolucion::REEMBOLSO, "R1");
    }

    private static function fila(Money $monto, string $creado, TipoDevolucion $tipo = TipoDevolucion::REEMBOLSO): ReembolsoPago
    {
        $fila = new ReembolsoPago(null, "C1", null, null, $tipo, $monto, "Boletos anulados a pedido del cliente", null);
        (new \ReflectionProperty(ReembolsoPago::class, "creado"))->setValue($fila, self::hora($creado));

        return $fila;
    }

    private static function incierta(Money $monto, string $creado, TipoDevolucion $tipo = TipoDevolucion::REEMBOLSO): ReembolsoPago
    {
        $fila = self::fila($monto, $creado, $tipo);
        $fila->cerrar(EstadoReembolso::INCIERTO, $tipo, null, self::SIN_RESPUESTA);

        return $fila;
    }

    /** @param list<TransaccionPasarela> $relacionadas */
    private static function cobro(array $relacionadas): TransaccionPasarela
    {
        return new TransaccionPasarela("C1", self::hora("08:00"), "token", Money::GTQ(25000), EstadoTransaccion::COBRADA, relacionadas: $relacionadas);
    }

    private static function relacionada(string $id, EstadoTransaccion $estado, ?Money $monto, ?string $hora): TransaccionPasarela
    {
        return new TransaccionPasarela($id, $hora !== null ? self::hora($hora) : null, "C1", $monto, $estado);
    }

    private static function hora(string $hora): \DateTimeImmutable
    {
        return new \DateTimeImmutable("2026-11-29 {$hora}");
    }
}
