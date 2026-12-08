<?php

declare(strict_types=1);

namespace App\Programador;

/**
 * Un número que una tarea usa al correr y que se puede cambiar desde la
 * administración (cuántos días se guardan las lecturas GPS, cuántos minutos
 * después de su hora se inicia una salida…). Su valor efectivo lo da
 * `PlanTarea::parametro()`; sin ajuste, el `defecto`.
 */
final readonly class ParametroTarea
{
    public function __construct(
        public string $clave,
        public string $etiqueta,
        public int $defecto,
        public int $minimo,
        public int $maximo,
        public string $unidad,
        public string $ayuda = '',
    ) {}

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'clave' => $this->clave,
            'etiqueta' => $this->etiqueta,
            'defecto' => $this->defecto,
            'minimo' => $this->minimo,
            'maximo' => $this->maximo,
            'unidad' => $this->unidad,
            'ayuda' => $this->ayuda,
        ];
    }
}
