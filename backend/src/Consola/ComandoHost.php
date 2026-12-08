<?php

declare(strict_types=1);

namespace App\Consola;

/**
 * Un comando que solo se corre en el servidor, fuera de los contenedores
 * (`make …`, `docker compose …`): Docker, despliegue, pruebas. La aplicación
 * no tiene acceso a Docker ni al checkout completo, y no debe tenerlo: la
 * pantalla los muestra para copiarlos.
 */
final readonly class ComandoHost
{
    public function __construct(
        public string $comando,
        public Tema $tema,
        public string $grupo,
        public string $descripcion,
    ) {}

    /** @return array<string, string> */
    public function toArray(): array
    {
        return ['comando' => $this->comando, 'tema' => $this->tema->value, 'grupo' => $this->grupo, 'descripcion' => $this->descripcion];
    }
}
