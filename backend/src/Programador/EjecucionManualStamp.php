<?php

declare(strict_types=1);

namespace App\Programador;

use Symfony\Component\Messenger\Stamp\StampInterface;

/**
 * Marca una tarea puesta en la cola a mano («Ejecutar ahora», `--ejecutar=`):
 * corre aunque esté pausada y su corrida queda con quién la pidió.
 */
final readonly class EjecucionManualStamp implements StampInterface
{
    public function __construct(public string $quien) {}
}
