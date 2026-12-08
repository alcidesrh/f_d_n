<?php

declare(strict_types=1);

namespace App\Programador;

/**
 * Lo que la administración cambió de una tarea (puro; tabla
 * `configuracion_tarea`). Lo que queda en null es lo del catálogo (`Tarea`).
 *
 * - `activa`: pausada, el programador la sigue poniendo en la cola a su hora
 *   pero el worker no la corre (sí la corre «Ejecutar ahora»).
 * - `frecuencia` y `tolerancia`: «N minutes|hours|days».
 * - `hora`: «HH:MM», el ancla del horario (en una diaria, la hora a la que corre).
 * - `parametros`: clave → número, solo los que declara `Tarea::parametros()`.
 */
final readonly class AjusteTarea
{
    private const INTERVALO = '/^\s*(\d{1,4})\s*(minute|minutes|minuto|minutos|hour|hours|hora|horas|day|days|dia|dias|día|días)\s*$/iu';
    private const SEGUNDOS = ['minute' => 60, 'hour' => 3600, 'day' => 86400];
    /** Un mes: más que eso no es una tarea programada. */
    private const MAXIMO = 31 * 86400;

    /** @param array<string, int> $parametros */
    public function __construct(
        public bool $activa = true,
        public ?string $frecuencia = null,
        public ?string $hora = null,
        public ?string $tolerancia = null,
        public array $parametros = [],
        public ?string $cambiadoEn = null,
        public ?string $cambiadoPor = null,
    ) {}

    /**
     * Valida lo que llega de la pantalla. Una clave ausente conserva lo que
     * tenía `$actual`; null o '' vuelve a lo del catálogo.
     *
     * @param array<string, mixed> $datos
     *
     * @throws AjusteTareaInvalido
     */
    public static function validar(Tarea $tarea, array $datos, ?self $actual = null, string $horaReportes = '06:00'): self
    {
        $actual ??= new self();
        $activa = array_key_exists('activa', $datos) ? $datos['activa'] : $actual->activa;
        if (!is_bool($activa)) {
            throw new AjusteTareaInvalido('«activa» debe ser verdadero o falso.', 'activa');
        }
        $frecuencia = array_key_exists('frecuencia', $datos) ? self::intervaloOpcional($datos['frecuencia'], 'frecuencia') : $actual->frecuencia;
        $tolerancia = array_key_exists('tolerancia', $datos) ? self::intervaloOpcional($datos['tolerancia'], 'tolerancia') : $actual->tolerancia;
        $hora = array_key_exists('hora', $datos) ? self::horaOpcional($datos['hora']) : $actual->hora;

        $parametros = $actual->parametros;
        if (array_key_exists('parametros', $datos)) {
            if (!is_array($datos['parametros'])) {
                throw new AjusteTareaInvalido('«parametros» debe ser un objeto.', 'parametros');
            }
            $declarados = [];
            foreach ($tarea->parametros() as $p) {
                $declarados[$p->clave] = $p;
            }
            foreach ($datos['parametros'] as $clave => $valor) {
                $p = $declarados[$clave] ?? throw new AjusteTareaInvalido(sprintf('La tarea no tiene el parámetro «%s».', $clave), 'parametros');
                if ($valor === null || $valor === '') {
                    unset($parametros[$clave]);
                    continue;
                }
                if (!is_int($valor) && !(is_string($valor) && ctype_digit($valor))) {
                    throw new AjusteTareaInvalido(sprintf('«%s» debe ser un número entero.', $p->etiqueta), 'parametros.' . $clave);
                }
                $valor = (int) $valor;
                if ($valor < $p->minimo || $valor > $p->maximo) {
                    throw new AjusteTareaInvalido(sprintf('«%s» va de %d a %d %s.', $p->etiqueta, $p->minimo, $p->maximo, $p->unidad), 'parametros.' . $clave);
                }
                $parametros[$clave] = $valor;
            }
        }

        $ajuste = new self($activa, $frecuencia, $hora, $tolerancia, $parametros);
        $plan = PlanTarea::de($tarea, $horaReportes, $ajuste);
        if (self::segundos($plan->tolerancia) <= self::segundos($plan->frecuencia)) {
            throw new AjusteTareaInvalido(sprintf('La tolerancia (%s) tiene que ser mayor que la frecuencia (%s): si no, la tarea se daría por detenida entre dos corridas.', $plan->tolerancia, $plan->frecuencia), 'tolerancia');
        }

        return $ajuste;
    }

    /** ¿Cambia algo respecto del catálogo? */
    public function vacio(): bool
    {
        return $this->activa && $this->frecuencia === null && $this->hora === null && $this->tolerancia === null && $this->parametros === [];
    }

    /** «10 minutos» / «2 hours» / «1 día» → «10 minutes», «2 hours», «1 day»; null si no se entiende. */
    public static function normalizarIntervalo(string $texto): ?string
    {
        if (preg_match(self::INTERVALO, $texto, $m) !== 1 || (int) $m[1] < 1) {
            return null;
        }
        $unidad = match (mb_strtolower($m[2])) {
            'minute', 'minutes', 'minuto', 'minutos' => 'minute',
            'hour', 'hours', 'hora', 'horas' => 'hour',
            default => 'day',
        };
        $n = (int) $m[1];
        if ($n * self::SEGUNDOS[$unidad] > self::MAXIMO) {
            return null;
        }

        return $n . ' ' . $unidad . ($n === 1 ? '' : 's');
    }

    /** Segundos de un intervalo ya normalizado («10 minutes» → 600). */
    public static function segundos(string $intervalo): int
    {
        [$n, $unidad] = explode(' ', $intervalo) + [1 => 'minute'];

        return (int) $n * self::SEGUNDOS[rtrim($unidad, 's')];
    }

    private static function intervaloOpcional(mixed $valor, string $campo): ?string
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        $normal = is_string($valor) ? self::normalizarIntervalo($valor) : null;
        if ($normal === null) {
            throw new AjusteTareaInvalido(sprintf('«%s» no es un intervalo válido: use, por ejemplo, «10 minutes», «2 hours» o «1 day» (de 1 minuto a 31 días).', is_scalar($valor) ? (string) $valor : '?'), $campo);
        }

        return $normal;
    }

    private static function horaOpcional(mixed $valor): ?string
    {
        if ($valor === null || $valor === '') {
            return null;
        }
        if (!is_string($valor) || preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $valor) !== 1) {
            throw new AjusteTareaInvalido('La hora va como HH:MM (24 horas).', 'hora');
        }

        return $valor;
    }
}
