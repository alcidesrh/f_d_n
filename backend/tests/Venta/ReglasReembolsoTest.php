<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\Enum\EstadoPagoWeb;
use App\Venta\Pago\Transacciones\ReglasReembolso;
use Money\Money;
use PHPUnit\Framework\TestCase;

final class ReglasReembolsoTest extends TestCase
{
    public function testCobradoSinVentaSeDevuelveTodoMenosLoYaDevuelto(): void
    {
        $tope = ReglasReembolso::tope(EstadoPagoWeb::REEMBOLSO_PENDIENTE, Money::GTQ(25000), Money::GTQ(0), Money::GTQ(0), Money::GTQ(0), Money::GTQ(0));
        self::assertTrue($tope["monto"]->equals(Money::GTQ(25000)));

        $tope = ReglasReembolso::tope(EstadoPagoWeb::REEMBOLSO_PENDIENTE, Money::GTQ(25000), Money::GTQ(10000), Money::GTQ(0), Money::GTQ(0), Money::GTQ(0));
        self::assertTrue($tope["monto"]->equals(Money::GTQ(15000)));
        self::assertStringContainsString("Q 150.00", $tope["motivo"]);
    }

    public function testCompraSinBoletosAnuladosNoSeDevuelve(): void
    {
        $tope = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(25000), Money::GTQ(0), Money::GTQ(25000), Money::GTQ(0), Money::GTQ(0));

        self::assertTrue($tope["monto"]->isZero());
        self::assertStringContainsString("Anule primero", $tope["motivo"]);
    }

    public function testCompraConBoletosAnuladosDevuelveLoQueCostaron(): void
    {
        // Dos de cuatro asientos anulados (Q 62.50 cada uno, con recargo).
        $tope = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(25000), Money::GTQ(0), Money::GTQ(25000), Money::GTQ(12500), Money::GTQ(0));
        self::assertTrue($tope["monto"]->equals(Money::GTQ(12500)));

        // Ya se devolvió uno: queda el otro.
        $tope = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(25000), Money::GTQ(6250), Money::GTQ(25000), Money::GTQ(12500), Money::GTQ(6250));
        self::assertTrue($tope["monto"]->equals(Money::GTQ(6250)));
        self::assertStringContainsString("menos lo ya devuelto", $tope["motivo"]);

        // Todo lo anulado ya se devolvió.
        $tope = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(25000), Money::GTQ(12500), Money::GTQ(25000), Money::GTQ(12500), Money::GTQ(12500));
        self::assertTrue($tope["monto"]->isZero());
        self::assertStringContainsString("Ya se devolvió", $tope["motivo"]);
    }

    public function testElTopeNoPasaDelCobroNiDeLoCobradoDeLaCompra(): void
    {
        // La compra se pagó en dos cobros (Q 200 y una modificación de Q 50) y se anuló todo.
        $deLaModificacion = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(5000), Money::GTQ(0), Money::GTQ(25000), Money::GTQ(25000), Money::GTQ(0));
        self::assertTrue($deLaModificacion["monto"]->equals(Money::GTQ(5000)));

        // Lo anulado pasa de lo cobrado (por ejemplo, un cambio que no se cobró): no más que lo cobrado.
        $delPago = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(20000), Money::GTQ(0), Money::GTQ(20000), Money::GTQ(30000), Money::GTQ(0));
        self::assertTrue($delPago["monto"]->equals(Money::GTQ(20000)));

        // Con lo devuelto de la modificación, del pago queda lo anulado menos eso.
        $delPago = ReglasReembolso::tope(EstadoPagoWeb::COMPLETADO, Money::GTQ(20000), Money::GTQ(0), Money::GTQ(25000), Money::GTQ(10000), Money::GTQ(5000));
        self::assertTrue($delPago["monto"]->equals(Money::GTQ(5000)));
    }

    public function testCobrosQueNoQuedaronNadaQueDevolver(): void
    {
        foreach ([EstadoPagoWeb::REEMBOLSADO, EstadoPagoWeb::RECHAZADO, EstadoPagoWeb::AUTENTICACION, EstadoPagoWeb::APROBADO] as $estado) {
            self::assertTrue(ReglasReembolso::tope($estado, Money::GTQ(25000), Money::GTQ(0), Money::GTQ(25000), Money::GTQ(25000), Money::GTQ(0))["monto"]->isZero(), $estado->value);
        }
    }

    public function testAnularPrimeroSoloPorElTotalYSinDevolucionesPrevias(): void
    {
        self::assertTrue(ReglasReembolso::anularPrimero(Money::GTQ(25000), Money::GTQ(25000), Money::GTQ(0)));
        self::assertFalse(ReglasReembolso::anularPrimero(Money::GTQ(12500), Money::GTQ(25000), Money::GTQ(0)));
        self::assertFalse(ReglasReembolso::anularPrimero(Money::GTQ(12500), Money::GTQ(25000), Money::GTQ(12500)));
    }
}
