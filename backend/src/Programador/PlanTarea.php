<?php

declare(strict_types=1);

namespace App\Programador;

/**
 * Cómo corre de verdad una tarea (puro): lo del catálogo (`Tarea`) con lo que
 * cambió la administración (`AjusteTarea`) encima. Lo usan el horario
 * (`Programa`), el worker (pausa y parámetros) y la pantalla.
 */
final readonly class PlanTarea
{
    /** @param array<string, int> $parametros los valores efectivos de `Tarea::parametros()` */
    public function __construct(
        public Tarea $tarea,
        public bool $activa,
        public string $frecuencia,
        public ?string $hora,
        public string $tolerancia,
        public array $parametros,
        public ?AjusteTarea $ajuste = null,
    ) {}

    public static function de(Tarea $tarea, string $horaReportes, ?AjusteTarea $ajuste = null): self
    {
        $parametros = [];
        foreach ($tarea->parametros() as $p) {
            $parametros[$p->clave] = $ajuste?->parametros[$p->clave] ?? $p->defecto;
        }

        return new self(
            $tarea,
            $ajuste?->activa ?? true,
            $ajuste?->frecuencia ?? $tarea->frecuencia(),
            $ajuste?->hora ?? $tarea->hora($horaReportes),
            $ajuste?->tolerancia ?? $tarea->tolerancia(),
            $parametros,
            $ajuste !== null && !$ajuste->vacio() ? $ajuste : null,
        );
    }

    public function parametro(string $clave): int
    {
        return $this->parametros[$clave] ?? throw new \LogicException(sprintf('La tarea %s no tiene el parámetro «%s».', $this->tarea->value, $clave));
    }

    /** «Cada minuto», «Cada 10 minutos», «Cada hora», «Cada día a las 01:30», «Cada 6 horas desde las 00:15». */
    public function cuando(): string
    {
        [$n, $unidad] = explode(' ', $this->frecuencia);
        $unidad = rtrim($unidad, 's');
        $cada = match (true) {
            $n === '1' && $unidad === 'minute' => 'Cada minuto',
            $n === '1' && $unidad === 'hour' => 'Cada hora',
            $n === '1' && $unidad === 'day' => 'Cada día',
            $unidad === 'minute' => "Cada {$n} minutos",
            $unidad === 'hour' => "Cada {$n} horas",
            default => "Cada {$n} días",
        };
        if ($this->hora === null) {
            return $cada;
        }

        return $unidad === 'day' ? "{$cada} a las {$this->hora}" : "{$cada} desde las {$this->hora}";
    }

    /** La próxima vez que el programador la pone en la cola después de `$ahora` (si su horario es el de ahora). */
    public function proxima(\DateTimeImmutable $ahora): ?\DateTimeImmutable
    {
        $segundos = AjusteTarea::segundos($this->frecuencia);
        if ($this->hora === null) {
            return null;
        }
        [$h, $m] = array_map('intval', explode(':', $this->hora));
        $ancla = $ahora->setTime($h, $m);
        if ($ancla > $ahora) {
            // El ancla de hoy aún no llega: puede haber corridas antes, contadas desde ayer.
            $ancla = $ancla->modify('-1 day');
        }
        $pasos = intdiv($ahora->getTimestamp() - $ancla->getTimestamp(), $segundos) + 1;

        return $ancla->modify(sprintf('+%d seconds', $pasos * $segundos));
    }
}
