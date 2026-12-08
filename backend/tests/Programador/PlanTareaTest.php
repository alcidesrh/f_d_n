<?php

declare(strict_types=1);

namespace App\Tests\Programador;

use App\Programador\AjusteTarea;
use App\Programador\AjusteTareaInvalido;
use App\Programador\EstadoDeTarea;
use App\Programador\PlanTarea;
use App\Programador\Programa;
use App\Programador\Tarea;
use PHPUnit\Framework\TestCase;

/** Ajustes de las tareas desde la administración y el plan que resulta (ADR-081). */
final class PlanTareaTest extends TestCase
{
    public function testNormalizaIntervalosEnEspanolEIngles(): void
    {
        self::assertSame('10 minutes', AjusteTarea::normalizarIntervalo('10 minutos'));
        self::assertSame('1 minute', AjusteTarea::normalizarIntervalo('1 minutes'));
        self::assertSame('2 hours', AjusteTarea::normalizarIntervalo(' 2 horas '));
        self::assertSame('1 day', AjusteTarea::normalizarIntervalo('1 día'));
        self::assertNull(AjusteTarea::normalizarIntervalo('0 minutes'));
        self::assertNull(AjusteTarea::normalizarIntervalo('cada rato'));
        self::assertNull(AjusteTarea::normalizarIntervalo('40 days'), 'más de un mes');
        self::assertSame(600, AjusteTarea::segundos('10 minutes'));
        self::assertSame(86400, AjusteTarea::segundos('1 day'));
    }

    public function testSinAjusteEsElCatalogo(): void
    {
        $plan = PlanTarea::de(Tarea::PURGAR_LECTURAS_GPS, '06:00');
        self::assertTrue($plan->activa);
        self::assertSame('1 day', $plan->frecuencia);
        self::assertSame('03:45', $plan->hora);
        self::assertSame(90, $plan->parametro('antiguedadDias'));
        self::assertNull($plan->ajuste);
    }

    public function testElAjusteSeSuperponeAlCatalogo(): void
    {
        $ajuste = AjusteTarea::validar(Tarea::PURGAR_LECTURAS_GPS, ['frecuencia' => '12 horas', 'hora' => '00:30', 'parametros' => ['antiguedadDias' => '30']]);
        $plan = PlanTarea::de(Tarea::PURGAR_LECTURAS_GPS, '06:00', $ajuste);
        self::assertSame('12 hours', $plan->frecuencia);
        self::assertSame(30, $plan->parametro('antiguedadDias'));
        self::assertSame('Cada 12 horas desde las 00:30', $plan->cuando());
        // Lo que no llega se conserva; null vuelve al catálogo.
        $otro = AjusteTarea::validar(Tarea::PURGAR_LECTURAS_GPS, ['hora' => null], $ajuste);
        self::assertSame('12 hours', $otro->frecuencia);
        self::assertNull($otro->hora);
        self::assertSame('03:45', PlanTarea::de(Tarea::PURGAR_LECTURAS_GPS, '06:00', $otro)->hora);
    }

    public function testCuandoLegible(): void
    {
        self::assertSame('Cada minuto', Tarea::PURGAR_VENTA->cuando('06:00'));
        self::assertSame('Cada hora', Tarea::BITACORA_DIARIA->cuando('06:00'));
        self::assertSame('Cada 30 minutos', Tarea::VIGILAR_OPERACION->cuando('06:00'));
        self::assertSame('Cada día a las 06:30', Tarea::REPORTES_DIARIOS->cuando('06:30'));
    }

    /** @return iterable<string, array{Tarea, array<string, mixed>, string}> */
    public static function invalidos(): iterable
    {
        yield 'frecuencia ilegible' => [Tarea::PURGAR_VENTA, ['frecuencia' => 'pronto'], 'frecuencia'];
        yield 'hora' => [Tarea::PURGAR_VENTA, ['hora' => '25:00'], 'hora'];
        yield 'tolerancia menor que la frecuencia' => [Tarea::PURGAR_VENTA, ['frecuencia' => '1 hour', 'tolerancia' => '30 minutes'], 'tolerancia'];
        yield 'frecuencia que pasa la tolerancia del catálogo' => [Tarea::PURGAR_VENTA, ['frecuencia' => '1 hour'], 'tolerancia'];
        yield 'parámetro desconocido' => [Tarea::PURGAR_VENTA, ['parametros' => ['x' => 1]], 'parametros'];
        yield 'parámetro fuera de rango' => [Tarea::PURGAR_LECTURAS_GPS, ['parametros' => ['antiguedadDias' => 1]], 'parametros.antiguedadDias'];
        yield 'activa no booleana' => [Tarea::PURGAR_VENTA, ['activa' => 'no'], 'activa'];
    }

    /** @param array<string, mixed> $datos */
    #[\PHPUnit\Framework\Attributes\DataProvider('invalidos')]
    public function testRechazaAjustesInvalidos(Tarea $tarea, array $datos, string $campo): void
    {
        try {
            AjusteTarea::validar($tarea, $datos);
            self::fail('Debió rechazarse');
        } catch (AjusteTareaInvalido $e) {
            self::assertSame($campo, $e->detalle['campo']);
        }
    }

    public function testUnAjusteQueNoCambiaNadaEstaVacio(): void
    {
        self::assertTrue(AjusteTarea::validar(Tarea::PURGAR_VENTA, ['frecuencia' => '', 'activa' => true])->vacio());
        self::assertFalse(AjusteTarea::validar(Tarea::PURGAR_VENTA, ['activa' => false])->vacio());
    }

    public function testElHorarioUsaElPlan(): void
    {
        $plan = PlanTarea::de(Tarea::REPORTES_DIARIOS, '06:00', new AjusteTarea(hora: '07:15'));
        $siguiente = Programa::recurrente(Tarea::REPORTES_DIARIOS, '06:00', $plan)->getTrigger()->getNextRunDate(new \DateTimeImmutable('2026-12-07 08:00'));
        self::assertSame('2026-12-08 07:15', $siguiente?->format('Y-m-d H:i'));
    }

    public function testProximaCorridaDeUnaConAncla(): void
    {
        $plan = PlanTarea::de(Tarea::PURGAR_LECTURAS_GPS, '06:00', new AjusteTarea(frecuencia: '6 hours', hora: '00:30'));
        self::assertSame('2026-12-07 12:30', $plan->proxima(new \DateTimeImmutable('2026-12-07 08:00'))?->format('Y-m-d H:i'));
        self::assertSame('2026-12-08 00:30', $plan->proxima(new \DateTimeImmutable('2026-12-07 22:00'))?->format('Y-m-d H:i'));
        self::assertNull(PlanTarea::de(Tarea::PURGAR_VENTA, '06:00')->proxima(new \DateTimeImmutable()), 'por intervalo depende de cuándo arrancó el programador');
    }

    public function testPausadaNoSeDaPorDetenidaYUsaLaToleranciaAjustada(): void
    {
        $ahora = new \DateTimeImmutable('2026-12-07 12:00');
        $vieja = $ahora->modify('-1 hour');
        self::assertTrue((new EstadoDeTarea(Tarea::PURGAR_VENTA, ultimoExito: $vieja))->detenida($ahora));
        self::assertFalse((new EstadoDeTarea(Tarea::PURGAR_VENTA, ultimoExito: $vieja, pausada: true))->detenida($ahora));
        self::assertFalse((new EstadoDeTarea(Tarea::PURGAR_VENTA, ultimoExito: $vieja, tolerancia: '2 hours'))->detenida($ahora));
    }

    public function testEnCursoEInterrumpida(): void
    {
        $ahora = new \DateTimeImmutable('2026-12-07 12:00');
        $corriendo = new EstadoDeTarea(Tarea::PURGAR_VENTA, ultimoInicio: $ahora->modify('-2 minutes'), ultimoFin: $ahora->modify('-3 minutes'));
        self::assertTrue($corriendo->enCurso($ahora));
        self::assertFalse($corriendo->interrumpida($ahora));
        $muerta = new EstadoDeTarea(Tarea::PURGAR_VENTA, ultimoInicio: $ahora->modify('-2 hours'));
        self::assertFalse($muerta->enCurso($ahora));
        self::assertTrue($muerta->interrumpida($ahora));
        $terminada = new EstadoDeTarea(Tarea::PURGAR_VENTA, ultimoInicio: $ahora->modify('-2 minutes'), ultimoFin: $ahora->modify('-1 minute'));
        self::assertFalse($terminada->enCurso($ahora));
    }

    public function testParametrosDeclaradosConDefectoEnRango(): void
    {
        foreach (Tarea::cases() as $tarea) {
            foreach ($tarea->parametros() as $p) {
                self::assertGreaterThanOrEqual($p->minimo, $p->defecto, "{$tarea->value}.{$p->clave}");
                self::assertLessThanOrEqual($p->maximo, $p->defecto, "{$tarea->value}.{$p->clave}");
            }
        }
    }
}
