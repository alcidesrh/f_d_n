<?php

declare(strict_types=1);

namespace App\Programador;

use Psr\Log\LoggerInterface;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\Messenger\Event\WorkerRunningEvent;

/**
 * En el contenedor `programador` (`messenger:consume scheduler_fdn`): cada
 * pocos segundos mira si la administración cambió la frecuencia o la hora
 * de alguna tarea y, si cambió, rehace el horario (`Programa`). En los
 * workers no consulta nada: `Programa` no armó horario ahí.
 */
#[AsEventListener]
final class RecargarPrograma
{
    private const CADA_S = 15.0;

    private float $mirado = 0.0;

    public function __construct(
        private readonly Programa $programa,
        private readonly LoggerInterface $logger,
    ) {}

    public function __invoke(WorkerRunningEvent $evento): void
    {
        $ahora = microtime(true);
        if ($ahora - $this->mirado < self::CADA_S) {
            return;
        }
        $this->mirado = $ahora;
        try {
            if ($this->programa->recargarSiCambio()) {
                $this->logger->info('Programador: horario rehecho con los ajustes nuevos de las tareas.');
            }
        } catch (\Throwable $e) {
            // Un ajuste ilegible no puede tumbar el programador: sigue con el horario que tenía.
            $this->logger->error('Programador: no se pudo recargar el horario: {error}', ['error' => $e->getMessage(), 'exception' => $e]);
        }
    }
}
