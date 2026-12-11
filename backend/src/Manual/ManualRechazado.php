<?php

declare(strict_types=1);

namespace App\Manual;

use App\Excepcion\Rechazo;

/**
 * Motivo por el que no se pudo leer, guardar, ordenar o subir algo del
 * manual, con un mensaje apto para el usuario. Sin atrapar, se responde
 * como `{ error, codigo, ...detalle }`.
 */
final class ManualRechazado extends Rechazo
{
    /** @param array<string, mixed> $detalle */
    public function __construct(string $mensaje, string $codigo = "manual_invalido", int $estadoHttp = 422, array $detalle = [])
    {
        parent::__construct($mensaje, $codigo, $estadoHttp, $detalle);
    }
}
