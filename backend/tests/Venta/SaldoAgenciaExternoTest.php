<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\Agencia;
use App\Entity\AgenciaMovimiento;
use App\Entity\BoletoVenta;
use App\Entity\Enum\TipoMovimientoAgencia;
use App\Entity\Usuario;
use App\Excepcion\Rechazo;
use App\Venta\Agencia\SaldoAgencia;
use App\Venta\Agencia\SaldoExterno;
use App\Venta\Excepcion\SaldoInsuficiente;
use App\Venta\Transaccion;
use Doctrine\DBAL\Connection;
use Doctrine\ORM\EntityManagerInterface;
use Money\Money;
use PHPUnit\Framework\TestCase;
use Symfony\Contracts\EventDispatcher\EventDispatcherInterface;

/**
 * El saldo de la agencia cuando lo lleva otro libro (ADR-087: el legado):
 * antes de moverlo se iguala con el de allá, y aquí no se acredita ni se
 * ajusta.
 */
final class SaldoAgenciaExternoTest extends TestCase
{
    /** @var list<AgenciaMovimiento> */
    private array $movimientos = [];

    /** @var array<int, Agencia> */
    private array $agencias = [];

    public function testAntesDeCobrarIgualaConElSaldoDeAlla(): void
    {
        $agencia = $this->agencia(180, 50000);
        $this->saldo([180 => 100000])->debitarVenta($agencia, $this->venta(25000), new Usuario());

        $this->assertSame(75000, $agencia->getSaldo());
        $this->assertSame(
            [["ajuste", 50000, 100000, SaldoAgencia::IGUALADO], ["venta", -25000, 75000, null]],
            $this->resumen(),
        );
    }

    public function testElSaldoDeAllaDecideSiAlcanza(): void
    {
        $agencia = $this->agencia(180, 50000);
        try {
            $this->saldo([180 => 20000])->debitarVenta($agencia, $this->venta(25000), new Usuario());
            $this->fail("cobró con el saldo de aquí");
        } catch (SaldoInsuficiente $e) {
            $this->assertSame(20000, $e->detalle["saldo"]);
        }
    }

    public function testSinOtroLibroNadaCambia(): void
    {
        $agencia = $this->agencia(180, 50000);
        $this->saldo([])->debitarVenta($agencia, $this->venta(25000), new Usuario());

        $this->assertSame([["venta", -25000, 25000, null]], $this->resumen());
    }

    public function testDepositosYAjustesSeHacenAlla(): void
    {
        $agencia = $this->agencia(180, 50000);
        $saldo = $this->saldo([180 => 50000]);
        foreach ([
            fn() => $saldo->depositar($agencia, 10000, new Usuario(), "B-1", null, true),
            fn() => $saldo->ajustar($agencia, 10000, new Usuario(), "corrección"),
        ] as $operacion) {
            try {
                $operacion();
                $this->fail("acreditó aquí un saldo que se lleva allá");
            } catch (Rechazo $e) {
                $this->assertSame("saldo_en_legado", $e->codigo);
            }
        }
        $this->assertSame([], $this->movimientos);
        $this->assertSame(50000, $agencia->getSaldo());
    }

    public function testElCicloIgualaSoloLasQueDifieren(): void
    {
        $this->agencia(180, 50000);
        $this->agencia(181, 1000);
        $this->agencia(182, 7000);

        // 182 no la lleva el otro libro: queda como está.
        $igualadas = $this->saldo([180 => 70000, 181 => 1000])->igualar();

        $this->assertSame(1, $igualadas);
        $this->assertSame([["ajuste", 20000, 70000, SaldoAgencia::IGUALADO]], $this->resumen());
        $this->assertSame(7000, $this->agencias[182]->getSaldo());
    }

    /** @param array<int, int> $alla */
    private function saldo(array $alla): SaldoAgencia
    {
        $conexion = $this->createStub(Connection::class);
        $conexion->method("fetchAllKeyValue")->willReturnCallback(
            fn() => array_map(static fn(Agencia $a) => $a->getSaldo(), $this->agencias),
        );
        $conexion->method("isTransactionActive")->willReturn(true);
        $em = $this->createStub(EntityManagerInterface::class);
        $em->method("getConnection")->willReturn($conexion);
        $em->method("find")->willReturnCallback(fn(string $clase, mixed $id) => $this->agencias[(int) $id] ?? null);
        $em->method("persist")->willReturnCallback(function (object $o): void {
            if ($o instanceof AgenciaMovimiento) {
                $this->movimientos[] = $o;
            }
        });
        $externo = new class ($alla) implements SaldoExterno {
            /** @param array<int, int> $alla */
            public function __construct(private readonly array $alla) {}

            public function saldos(array $agencias): array
            {
                return array_intersect_key($this->alla, array_flip($agencias));
            }
        };

        return new SaldoAgencia($em, new Transaccion($em), $this->createStub(EventDispatcherInterface::class), $externo);
    }

    private function agencia(int $id, int $saldo): Agencia
    {
        $agencia = (new Agencia())->setNombre("Agencia {$id}")->setMoneda("GTQ")->setPorcentajeBonificacion("10.00");
        $agencia->setId($id);
        $agencia->aplicarMovimiento($saldo);

        return $this->agencias[$id] = $agencia;
    }

    private function venta(int $centavos): BoletoVenta
    {
        return (new BoletoVenta())->setTotal(Money::GTQ($centavos));
    }

    /** @return list<array{string, int, int, ?string}> */
    private function resumen(): array
    {
        return array_map(
            static fn(AgenciaMovimiento $m) => [$m->getTipo()->value, $m->getMonto(), $m->getSaldoResultante(), $m->getObservacion()],
            $this->movimientos,
        );
    }
}
