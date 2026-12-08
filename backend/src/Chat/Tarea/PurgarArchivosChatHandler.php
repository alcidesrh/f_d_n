<?php

declare(strict_types=1);

namespace App\Chat\Tarea;

use App\Chat\Archivos;
use App\Programador\AjustesTareas;
use App\Programador\Tarea;
use Psr\Clock\ClockInterface;
use Symfony\Component\Messenger\Attribute\AsMessageHandler;

#[AsMessageHandler]
final class PurgarArchivosChatHandler
{
    public function __construct(
        private readonly Archivos $archivos,
        private readonly ClockInterface $reloj,
        private readonly ?AjustesTareas $ajustes = null,
    ) {}

    /** @return array{borrados: int} */
    public function __invoke(PurgarArchivosChat $mensaje): array
    {
        return ["borrados" => $this->archivos->purgarSueltos(\DateTimeImmutable::createFromInterface($this->reloj->now())->modify($this->antiguedad()))];
    }

    /** La ajustada en la administración (horas), o la de siempre. */
    private function antiguedad(): string
    {
        return $this->ajustes === null
            ? PurgarArchivosChat::ANTIGUEDAD
            : sprintf('-%d hours', $this->ajustes->plan(Tarea::PURGAR_ARCHIVOS_CHAT)->parametro('antiguedadHoras'));
    }
}
