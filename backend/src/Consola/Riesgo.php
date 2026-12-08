<?php

declare(strict_types=1);

namespace App\Consola;

/** Qué tanto toca un comando: la pantalla pide más confirmación cuanto más arriesgado. */
enum Riesgo: string
{
    /** Solo informa. */
    case LECTURA = 'lectura';
    /** Escribe en la base de aquí. */
    case CAMBIA = 'cambia';
    /** Escribe en el legado, borra datos o cambia el esquema: se confirma escribiendo el nombre. */
    case PELIGROSO = 'peligroso';
}
