<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Entity\ConfiguracionPagina;
use App\Entity\PagoWeb;
use App\Venta\EnLinea\AjustesPagina;
use App\Venta\EnLinea\MantenimientoPagina;
use App\Venta\EnLinea\TasaDolar;
use App\Venta\Excepcion\VentaRechazada;
use Doctrine\ORM\EntityManagerInterface;
use Money\Money;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;
use Psr\Clock\ClockInterface;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\HttpKernelInterface;
use Symfony\Component\Uid\Uuid;
use Twig\Environment;
use Twig\Loader\ArrayLoader;

/** Pago en dólares en la página web y página en mantenimiento. */
final class PagoDolaresTest extends TestCase
{
    public function testLaTasaSeNormalizaYValida(): void
    {
        self::assertSame("7.0000", TasaDolar::de("7")->quetzales);
        self::assertSame("7.7500", TasaDolar::de("7,75")->quetzales);
        self::assertSame(TasaDolar::POR_DEFECTO, (new ConfiguracionPagina())->getTasaDolar());
        foreach (["", "abc", "0", "0.5", "101"] as $mala) {
            try {
                TasaDolar::de($mala);
                self::fail("Aceptó {$mala}");
            } catch (VentaRechazada $e) {
                self::assertSame("tasa_invalida", $e->codigo);
            }
        }
    }

    /** @return iterable<array{string, int, int}> */
    public static function conversiones(): iterable
    {
        yield "Q 100 a 7" => ["7", 10000, 1429];
        yield "Q 70 a 7" => ["7", 7000, 1000];
        yield "Q 0.05 a 7: medio centavo hacia arriba" => ["7", 5, 1];
        yield "Q 155.50 a 7.75" => ["7.75", 15550, 2006];
    }

    #[DataProvider("conversiones")]
    public function testConvierteQuetzalesADolaresAlCentavo(string $tasa, int $quetzales, int $dolares): void
    {
        $usd = TasaDolar::de($tasa)->aDolares(Money::GTQ($quetzales));

        self::assertSame("USD", $usd->getCurrency()->getCode());
        self::assertSame((string) $dolares, $usd->getAmount());
    }

    public function testLaMonedaPedidaEsDolaresOQuetzales(): void
    {
        self::assertSame("USD", TasaDolar::moneda("usd"));
        self::assertSame("GTQ", TasaDolar::moneda("GTQ"));
        self::assertSame("GTQ", TasaDolar::moneda(null));
        self::assertSame("GTQ", TasaDolar::moneda("EUR"));
    }

    public function testElPagoEnDolaresGuardaLoCobradoYLaTasa(): void
    {
        $tasa = TasaDolar::de("7");
        $total = Money::GTQ(10000);
        $pago = new PagoWeb(Uuid::v4(), $total, ["email" => "a@b.c"], "visa", "1111", null, "0.00", 1, $tasa->aDolares($total), $tasa->quetzales);

        self::assertTrue($pago->getMonto()->equals($total), "la venta y la factura quedan en quetzales");
        self::assertSame("USD", $pago->getCobrado()->getCurrency()->getCode());
        self::assertSame("1429", $pago->getCobrado()->getAmount());
        self::assertSame("7.0000", $pago->getTasaCambio());
        // Todo el monto es exactamente lo cobrado; una parte se convierte con la tasa del cobro.
        self::assertSame("1429", $pago->enMonedaCobrada($total)->getAmount());
        self::assertSame("714", $pago->enMonedaCobrada(Money::GTQ(5000))->getAmount());
    }

    public function testElPagoEnQuetzalesCobraElMonto(): void
    {
        $pago = new PagoWeb(Uuid::v4(), Money::GTQ(10000), [], "visa", "1111");

        self::assertTrue($pago->getCobrado()->equals(Money::GTQ(10000)));
        self::assertNull($pago->getTasaCambio());
        self::assertTrue($pago->enMonedaCobrada(Money::GTQ(2500))->equals(Money::GTQ(2500)));
    }

    public function testLosHostsPublicosSeLeenConOSinEsquema(): void
    {
        self::assertSame(
            ["transportesfuentedelnorte.com", "www.transportesfuentedelnorte.com"],
            MantenimientoPagina::hosts("https://transportesfuentedelnorte.com, www.transportesfuentedelnorte.com:443"),
        );
        self::assertSame([], MantenimientoPagina::hosts(null));
    }

    /** @return iterable<array{string, string|null}> */
    public static function rutas(): iterable
    {
        yield ["/pagina/es/", "pagina"];
        yield ["/pagina", "pagina"];
        yield ["/pagina/es/pago", "pagina"];
        yield ["/api/publico/salidas", "api"];
        yield ["/api/publico/carritos", "api"];
        // Lo que ya se está pagando termina.
        yield ["/api/publico/carritos/abc", null];
        yield ["/api/publico/carritos/abc/pago", null];
        yield ["/api/publico/carritos/abc/huella", null];
        yield ["/api/publico/pagos/retorno", null];
        yield ["/api/publico/compras/abc", null];
        // El sistema del personal no se toca.
        yield ["/api/pagina/configuracion", null];
        yield ["/venta-en-linea", null];
    }

    #[DataProvider("rutas")]
    public function testQueCortaElMantenimiento(string $ruta, ?string $accion): void
    {
        self::assertSame($accion, MantenimientoPagina::accion($ruta));
    }

    public function testEnMantenimientoElDominioPublicoVaALaPaginaDeMantenimiento(): void
    {
        $listener = $this->mantenimiento(true);

        $r = $this->peticion($listener, "https://transportesfuentedelnorte.com/pagina/es/");
        self::assertSame(Response::HTTP_FOUND, $r?->getStatusCode());
        self::assertSame(MantenimientoPagina::RUTA, $r?->headers->get("Location"));

        $r = $this->peticion($listener, "https://transportesfuentedelnorte.com/pagina/mantenimiento");
        self::assertSame(Response::HTTP_SERVICE_UNAVAILABLE, $r?->getStatusCode());
        self::assertStringContainsString("mantenimiento", (string) $r?->getContent());

        $r = $this->peticion($listener, "https://transportesfuentedelnorte.com/api/publico/salidas");
        self::assertSame(Response::HTTP_SERVICE_UNAVAILABLE, $r?->getStatusCode());

        self::assertNull($this->peticion($listener, "https://transportesfuentedelnorte.com/api/publico/carritos/abc/pago"));
        // En el dominio del personal la página se sigue viendo.
        self::assertNull($this->peticion($listener, "https://fdn2.duckdns.org/pagina/es/"));
    }

    public function testSinMantenimientoLaPaginaDeMantenimientoVuelveAlInicio(): void
    {
        $listener = $this->mantenimiento(false);

        self::assertNull($this->peticion($listener, "https://transportesfuentedelnorte.com/pagina/es/"));
        $r = $this->peticion($listener, "https://transportesfuentedelnorte.com/pagina/mantenimiento");
        self::assertSame(Response::HTTP_FOUND, $r?->getStatusCode());
        self::assertSame("/pagina/", $r?->headers->get("Location"));
    }

    private function mantenimiento(bool $encendido): MantenimientoPagina
    {
        $config = new ConfiguracionPagina();
        $config->actualizarPagina("7.0000", $encendido);
        $em = $this->createStub(EntityManagerInterface::class);
        $em->method("find")->willReturn($config);
        $twig = new Environment(new ArrayLoader(["pagina/mantenimiento.html.twig" => "en mantenimiento ({{ idioma }})"]));

        return new MantenimientoPagina(new AjustesPagina($em, $this->createStub(ClockInterface::class)), $twig, "transportesfuentedelnorte.com www.transportesfuentedelnorte.com");
    }

    private function peticion(MantenimientoPagina $listener, string $url): ?Response
    {
        $kernel = $this->createStub(HttpKernelInterface::class);
        $evento = new RequestEvent($kernel, Request::create($url), HttpKernelInterface::MAIN_REQUEST);
        $listener($evento);

        return $evento->getResponse();
    }
}
