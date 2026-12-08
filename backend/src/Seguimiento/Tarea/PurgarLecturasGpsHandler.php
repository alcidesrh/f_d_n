<?php

declare(strict_types=1);

namespace App\Seguimiento\Tarea;

use App\Seguimiento\HistorialGps;
use App\Seguimiento\TelefonosDePrueba;
use App\Programador\AjustesTareas;
use App\Programador\Tarea;
use Psr\Clock\ClockInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

#[AsMessageHandler]
final class PurgarLecturasGpsHandler
{
    public function __construct(
        private readonly HistorialGps $historial,
        private readonly TelefonosDePrueba $telefonos,
        private readonly ClockInterface $reloj,
        private readonly ?AjustesTareas $ajustes = null,
    ) {}

    /** @return array{borradas: int, deTelefonos: int} */
    public function __invoke(PurgarLecturasGps $mensaje): array
    {
        $antes = \DateTimeImmutable::createFromInterface($this->reloj->now())->modify($this->ajustes === null
            ? PurgarLecturasGps::ANTIGUEDAD
            : sprintf('-%d days', $this->ajustes->plan(Tarea::PURGAR_LECTURAS_GPS)->parametro('antiguedadDias')));

        return ['borradas' => $this->historial->purgar($antes), 'deTelefonos' => $this->telefonos->purgar($antes)];
    }
}
