<?php

declare(strict_types=1);

namespace App\Tests\Venta;

use App\Venta\EnLinea\UrlPagina;
use PHPUnit\Framework\TestCase;
use Symfony\Component\Routing\Generator\UrlGenerator;
use Symfony\Component\Routing\RequestContext;
use Symfony\Component\Routing\Route;
use Symfony\Component\Routing\RouteCollection;

final class UrlPaginaTest extends TestCase
{
    /** Como en un worker: sin petición, el host es el de DEFAULT_URI (el dominio del personal). */
    private function generador(): UrlGenerator
    {
        $rutas = new RouteCollection();
        $rutas->add("pagina", new Route("/pagina/{ruta}", ["ruta" => ""], ["ruta" => ".*"]));

        return new UrlGenerator($rutas, new RequestContext("", "GET", "fdn.transportesfuentedelnorte.com", "https"));
    }

    public function testSinPaginaOrigenElEnlaceSaleDelHostDelPersonal(): void
    {
        $paginas = new UrlPagina($this->generador(), null);

        self::assertSame(
            "https://fdn.transportesfuentedelnorte.com/pagina/es/mis-compras?llave=abc123",
            $paginas->absoluta("es/mis-compras", ["llave" => "abc123"]),
        );
    }

    public function testUnaPaginaOrigenVaciaEsLoMismoQueNinguna(): void
    {
        $paginas = new UrlPagina($this->generador(), "");

        self::assertSame("https://fdn.transportesfuentedelnorte.com/pagina/cobro/x", $paginas->absoluta("cobro/x"));
    }

    public function testConPaginaOrigenElEnlaceSaleDelDominioPublico(): void
    {
        $paginas = new UrlPagina($this->generador(), "https://transportesfuentedelnorte.com/");

        self::assertSame(
            "https://transportesfuentedelnorte.com/pagina/es/mis-compras?llave=abc123",
            $paginas->absoluta("es/mis-compras", ["llave" => "abc123"]),
        );
        self::assertSame("https://transportesfuentedelnorte.com/pagina/cobro/x", $paginas->absoluta("cobro/x"));
    }
}
