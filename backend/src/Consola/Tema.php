<?php

declare(strict_types=1);

namespace App\Consola;

/** Los tres temas de la administración del sistema, cada uno con su pantalla. */
enum Tema: string
{
    case SINCRONIZACION = 'sincronizacion';
    case SISTEMA = 'sistema';
    case PROGRAMADOR = 'programador';

    public function nombre(): string
    {
        return match ($this) {
            self::SINCRONIZACION => 'Migración y sincronización',
            self::SISTEMA => 'Sistema',
            self::PROGRAMADOR => 'Programador de tareas',
        };
    }
}
