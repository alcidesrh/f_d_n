<?php

declare(strict_types=1);

namespace App\Agencia;

/** Una petición de la app de agencias que no se puede atender (ADR-086). Se responde `{ error, codigo }`. */
final class AppAgenciaRechazada extends \RuntimeException
{
    public function __construct(string $mensaje, public readonly string $codigo, public readonly int $estado = 400)
    {
        parent::__construct($mensaje);
    }
}
