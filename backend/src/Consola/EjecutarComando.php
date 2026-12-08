<?php

declare(strict_types=1);

namespace App\Consola;

/** Correr la operación `id` de `operacion_consola` (cola `pesadas`). */
final readonly class EjecutarComando
{
    public function __construct(public int $id) {}
}
