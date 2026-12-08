<?php

declare(strict_types=1);

namespace App\Consola;

/**
 * Un comando de consola del catálogo de la administración (`CatalogoComandos`).
 * Los `ejecutable` se corren desde la pantalla en segundo plano
 * (`OperacionesConsola`); los demás se muestran con su `nota`: qué hace la
 * pantalla en su lugar o por qué solo se corre en el servidor.
 */
final readonly class ComandoAdministrable
{
    /**
     * @param list<ParametroComando> $parametros
     * @param array<string, mixed>   $fijos      lo que se pasa siempre (`--no-interaction`, `-v`…)
     */
    public function __construct(
        public string $comando,
        public Tema $tema,
        public string $grupo,
        public string $titulo,
        public string $descripcion,
        public Riesgo $riesgo = Riesgo::LECTURA,
        public array $parametros = [],
        public bool $ejecutable = true,
        public ?string $nota = null,
        public array $fijos = [],
        /** Pantalla de la aplicación que lo reemplaza (nombre de ruta del frontend). */
        public ?string $pantalla = null,
    ) {}

    /** El comando como se escribiría en la consola, sin parámetros. */
    public function linea(): string
    {
        $partes = ['bin/console', $this->comando];
        foreach ($this->parametros as $p) {
            $partes[] = $p->esOpcion()
                ? '[' . $p->nombre . ($p->tipo === 'bool' ? '' : '=…') . ']'
                : ($p->requerido ? '<' . $p->nombre . '>' : '[' . $p->nombre . ']');
        }

        return implode(' ', $partes);
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            'comando' => $this->comando,
            'tema' => $this->tema->value,
            'grupo' => $this->grupo,
            'titulo' => $this->titulo,
            'descripcion' => $this->descripcion,
            'riesgo' => $this->riesgo->value,
            'parametros' => array_map(static fn(ParametroComando $p) => $p->toArray(), $this->parametros),
            'ejecutable' => $this->ejecutable,
            'nota' => $this->nota,
            'pantalla' => $this->pantalla,
            'linea' => $this->linea(),
        ];
    }
}
