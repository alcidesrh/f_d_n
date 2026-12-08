<?php

declare(strict_types=1);

namespace App\Consola;

/**
 * Un argumento u opción de un comando que la pantalla deja llenar.
 *
 * - `nombre`: como lo entiende la consola (`dia`, `--reparar`, `--si-falla`).
 * - `tipo`: `bool` (opción sin valor), `texto`, `entero`, `fecha` (AAAA-MM-DD)
 *   u `opcion` (una de `opciones`). Con `multiple`, el valor va en una lista
 *   (argumentos como `pools` de `cache:pool:clear`).
 */
final readonly class ParametroComando
{
    /** @param list<string> $opciones */
    public function __construct(
        public string $nombre,
        public string $etiqueta,
        public string $tipo = 'bool',
        public string $ayuda = '',
        public bool $requerido = false,
        public array $opciones = [],
        public bool $multiple = false,
    ) {}

    public function esOpcion(): bool
    {
        return str_starts_with($this->nombre, '--');
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'nombre' => $this->nombre,
            'etiqueta' => $this->etiqueta,
            'tipo' => $this->tipo,
            'ayuda' => $this->ayuda,
            'requerido' => $this->requerido,
            'opciones' => $this->opciones,
        ];
    }
}
