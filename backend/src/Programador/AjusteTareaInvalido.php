<?php

declare(strict_types=1);

namespace App\Programador;

use App\Excepcion\Rechazo;

/** Un ajuste de tarea que no se puede guardar (frecuencia, hora, tolerancia o parámetro fuera de rango). */
final class AjusteTareaInvalido extends Rechazo
{
    public function __construct(string $mensaje, string $campo)
    {
        parent::__construct($mensaje, 'ajuste_tarea_invalido', 422, ['campo' => $campo]);
    }
}
