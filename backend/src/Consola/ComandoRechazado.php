<?php

declare(strict_types=1);

namespace App\Consola;

use App\Excepcion\Rechazo;

/** Un comando que no se puede correr desde la pantalla, o con esos parámetros. */
final class ComandoRechazado extends Rechazo
{
    /** @param array<string, mixed> $detalle */
    public function __construct(string $mensaje, string $codigo = 'comando_rechazado', int $estadoHttp = 422, array $detalle = [])
    {
        parent::__construct($mensaje, $codigo, $estadoHttp, $detalle);
    }
}
