<?php

declare(strict_types=1);

namespace App\Tests\Consola;

use App\Consola\CatalogoComandos;
use App\Consola\ComandoRechazado;
use App\Consola\Tema;
use Symfony\Bundle\FrameworkBundle\Console\Application;
use Symfony\Bundle\FrameworkBundle\Test\KernelTestCase;

/** El catálogo de comandos de la administración (ADR-081). */
final class CatalogoComandosTest extends KernelTestCase
{
    /** Cada comando del catálogo existe en la consola con los argumentos y opciones que declara. */
    public function testCadaComandoExisteConSusParametros(): void
    {
        $app = new Application(self::bootKernel());
        foreach (CatalogoComandos::administrables() as $c) {
            self::assertTrue($app->has($c->comando), "No existe {$c->comando}");
            $definicion = $app->find($c->comando)->getDefinition();
            foreach ($c->parametros as $p) {
                $nombre = ltrim($p->nombre, '-');
                self::assertTrue($p->esOpcion() ? $definicion->hasOption($nombre) : $definicion->hasArgument($nombre), "{$c->comando} no tiene {$p->nombre}");
            }
            foreach (array_keys($c->fijos) as $fijo) {
                $nombre = ltrim((string) $fijo, '-');
                self::assertTrue($definicion->hasOption($nombre) || $definicion->hasShortcut($nombre) || $app->getDefinition()->hasShortcut($nombre) || $app->getDefinition()->hasOption($nombre), "{$c->comando} no tiene {$fijo}");
            }
        }
    }

    public function testCadaTemaTieneComandos(): void
    {
        foreach (Tema::cases() as $tema) {
            self::assertNotEmpty(CatalogoComandos::administrables($tema), $tema->value);
        }
        self::assertNotEmpty(CatalogoComandos::host(Tema::SISTEMA));
        $nombres = array_map(static fn($c) => $c->comando, CatalogoComandos::administrables());
        self::assertSame($nombres, array_unique($nombres), 'sin repetidos');
        self::assertNull(CatalogoComandos::buscar('app:migrar:todo'), 'se quitó con ADR-056');
    }

    public function testArmaLaEntradaConSoloLoDeclarado(): void
    {
        $c = CatalogoComandos::buscar('app:sincronizacion:conciliar');
        self::assertNotNull($c);
        self::assertSame(
            ['command' => 'app:sincronizacion:conciliar', 'dia' => '2026-12-01', '--reparar' => true, '-v' => true, '--no-interaction' => true],
            CatalogoComandos::argumentos($c, ['dia' => '2026-12-01', '--reparar' => true]),
        );
        self::assertSame(['command' => 'app:sincronizacion:conciliar', '-v' => true, '--no-interaction' => true], CatalogoComandos::argumentos($c, ['--reparar' => false]));

        $pool = CatalogoComandos::buscar('cache:pool:clear');
        self::assertNotNull($pool);
        self::assertSame(['cache.tablero'], CatalogoComandos::argumentos($pool, ['pools' => 'cache.tablero'])['pools']);
    }

    /** @return iterable<string, array{string, array<string, mixed>}> */
    public static function rechazados(): iterable
    {
        yield 'no ejecutable' => ['app:sincronizar', []];
        yield 'parámetro que no declara' => ['app:sincronizacion:conciliar', ['--force' => true]];
        yield 'fecha inválida' => ['app:sincronizacion:conciliar', ['dia' => '2026-13-45; rm']];
        yield 'opción fuera de la lista' => ['app:sincronizacion:instalar-legado', ['--si-falla' => 'tal vez']];
        yield 'caché del programador' => ['cache:pool:clear', ['pools' => 'cache.programador']];
        yield 'falta requerido' => ['cache:pool:clear', []];
        yield 'texto con caracteres raros' => ['app:config:sync-metadata', ['entity' => 'Cliente; DROP']];
        yield 'entero negativo' => ['app:ruta:kilometros', ['--ruta' => '-1']];
    }

    /** @param array<string, mixed> $valores */
    #[\PHPUnit\Framework\Attributes\DataProvider('rechazados')]
    public function testRechaza(string $comando, array $valores): void
    {
        $c = CatalogoComandos::buscar($comando);
        self::assertNotNull($c);
        $this->expectException(ComandoRechazado::class);
        CatalogoComandos::argumentos($c, $valores);
    }
}
