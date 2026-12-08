<?php

declare(strict_types=1);

namespace App\Programador;

use App\Entity\EstadoTarea;
use Doctrine\DBAL\Connection;
use Psr\Clock\ClockInterface;

/**
 * Latido de las tareas (tabla `estado_tarea`, ADR-044) y su historial
 * (`corrida_tarea`, las corridas de los últimos días). Por DBAL y no por el
 * EntityManager: se escribe también cuando la tarea falló y dejó el
 * EntityManager cerrado, y no se mezcla con lo que la tarea tenga sin flush.
 */
final class RegistroTareas
{
    private const MAX_ERROR = 2000;
    /** Cuánto se guarda el historial de corridas. */
    public const HISTORIAL_DIAS = 14;

    private ?bool $hayHistorial = null;

    public function __construct(
        private readonly Connection $db,
        private readonly ClockInterface $reloj,
        private readonly ?AjustesTareas $ajustes = null,
    ) {}

    public function empezo(Tarea $tarea): \DateTimeImmutable
    {
        $ahora = \DateTimeImmutable::createFromInterface($this->reloj->now());
        $this->db->executeStatement(
            'INSERT INTO estado_tarea (codigo, primer_inicio, ultimo_inicio, corridas, fallos_seguidos) VALUES (:codigo, :ahora, :ahora, 0, 0)
             ON CONFLICT (codigo) DO UPDATE SET ultimo_inicio = EXCLUDED.ultimo_inicio,
                 primer_inicio = COALESCE(estado_tarea.primer_inicio, EXCLUDED.primer_inicio)',
            ['codigo' => $tarea->value, 'ahora' => self::fecha($ahora)],
        );

        return $ahora;
    }

    /** @param array<string, mixed>|null $resumen */
    public function termino(Tarea $tarea, \DateTimeImmutable $inicio, ?array $resumen, ?string $quien = null): void
    {
        $fin = $this->reloj->now();
        $json = $resumen === null ? null : json_encode($resumen, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
        $this->db->executeStatement(
            'UPDATE estado_tarea SET ultimo_fin = :fin, ultimo_exito = :fin, duracion_ms = :ms, resultado = :ok,
                    error = NULL, resumen = :resumen, corridas = corridas + 1, fallos_seguidos = 0
              WHERE codigo = :codigo',
            [
                'codigo' => $tarea->value,
                'fin' => self::fecha($fin),
                'ms' => self::ms($inicio, $fin),
                'ok' => EstadoTarea::OK,
                'resumen' => $json,
            ],
        );
        $this->anotar($tarea, $inicio, $fin, EstadoTarea::OK, null, $json, $quien);
    }

    public function fallo(Tarea $tarea, \DateTimeImmutable $inicio, \Throwable $e, ?string $quien = null): void
    {
        $fin = $this->reloj->now();
        $mensaje = mb_substr(sprintf('%s: %s', (new \ReflectionClass($e))->getShortName(), $e->getMessage()), 0, self::MAX_ERROR);
        $this->db->executeStatement(
            'UPDATE estado_tarea SET ultimo_fin = :fin, duracion_ms = :ms, resultado = :error, error = :mensaje,
                    corridas = corridas + 1, fallos_seguidos = fallos_seguidos + 1
              WHERE codigo = :codigo',
            [
                'codigo' => $tarea->value,
                'fin' => self::fecha($fin),
                'ms' => self::ms($inicio, $fin),
                'error' => EstadoTarea::ERROR,
                'mensaje' => $mensaje,
            ],
        );
        $this->anotar($tarea, $inicio, $fin, EstadoTarea::ERROR, $mensaje, null, $quien);
    }

    public function omitida(Tarea $tarea, ?string $quien = null): void
    {
        $this->db->executeStatement(
            'INSERT INTO estado_tarea (codigo, resultado, corridas, fallos_seguidos) VALUES (:codigo, :omitida, 0, 0)
             ON CONFLICT (codigo) DO UPDATE SET resultado = EXCLUDED.resultado',
            ['codigo' => $tarea->value, 'omitida' => EstadoTarea::OMITIDA],
        );
        $ahora = \DateTimeImmutable::createFromInterface($this->reloj->now());
        $this->anotar($tarea, $ahora, $ahora, EstadoTarea::OMITIDA, 'La corrida anterior seguía.', null, $quien);
    }

    /**
     * El estado de cada tarea del catálogo (las que nunca corrieron, vacías).
     * Cada una sabe desde cuándo corre el programador (la primera tarea que
     * empezó): así una diaria que aún no llega a su hora no se da por detenida.
     * Con los ajustes, la tolerancia es la ajustada y una pausada no se da por detenida.
     *
     * @return list<EstadoDeTarea>
     */
    public function todas(): array
    {
        $filas = [];
        $desde = null;
        foreach ($this->db->fetchAllAssociative('SELECT * FROM estado_tarea') as $f) {
            $filas[(string) $f['codigo']] = $f;
            if (is_string($f['primer_inicio'] ?? null) && ($desde === null || $f['primer_inicio'] < $desde)) {
                $desde = $f['primer_inicio'];
            }
        }
        $desde = $desde === null ? null : new \DateTimeImmutable($desde);

        return array_map(function (Tarea $t) use ($filas, $desde) {
            $plan = $this->ajustes?->plan($t);

            return EstadoDeTarea::deFila($t, $filas[$t->value] ?? null, $desde, $plan?->tolerancia, $plan !== null && !$plan->activa);
        }, Tarea::cases());
    }

    /**
     * Las últimas corridas de una tarea, de la más nueva a la más vieja.
     *
     * @return list<array{inicio: string, fin: ?string, duracionMs: ?int, resultado: string, error: ?string, resumen: ?array<string, mixed>, quien: ?string}>
     */
    public function historial(Tarea $tarea, int $limite = 50): array
    {
        if (!$this->hayHistorial()) {
            return [];
        }

        return array_map(static fn(array $f) => [
            'inicio' => (new \DateTimeImmutable((string) $f['inicio']))->format(DATE_ATOM),
            'fin' => isset($f['fin']) ? (new \DateTimeImmutable((string) $f['fin']))->format(DATE_ATOM) : null,
            'duracionMs' => isset($f['duracion_ms']) ? (int) $f['duracion_ms'] : null,
            'resultado' => (string) $f['resultado'],
            'error' => $f['error'] ?? null,
            'resumen' => is_string($f['resumen'] ?? null) ? json_decode($f['resumen'], true) : null,
            'quien' => $f['quien'] ?? null,
        ], $this->db->fetchAllAssociative(
            'SELECT * FROM corrida_tarea WHERE codigo = :codigo ORDER BY inicio DESC, id DESC LIMIT :limite',
            ['codigo' => $tarea->value, 'limite' => max(1, min(500, $limite))],
        ));
    }

    /**
     * Lo que el tablero necesita saber del programador.
     *
     * @return array{detenidas: list<string>, fallidos: int}
     */
    public function salud(\DateTimeImmutable $ahora): array
    {
        return [
            'detenidas' => array_values(array_map(
                static fn(EstadoDeTarea $e) => $e->tarea->nombre(),
                array_filter($this->todas(), static fn(EstadoDeTarea $e) => $e->detenida($ahora)),
            )),
            'fallidos' => $this->fallidos(),
        ];
    }

    /** Mensajes que agotaron sus reintentos (cola `failed`), por clase. */
    public function fallidos(): int
    {
        return (int) $this->db->fetchOne("SELECT COUNT(*) FROM messenger_messages WHERE queue_name = 'failed'");
    }

    private function anotar(Tarea $tarea, \DateTimeInterface $inicio, \DateTimeInterface $fin, string $resultado, ?string $error, ?string $resumen, ?string $quien): void
    {
        if (!$this->hayHistorial()) {
            return;
        }
        $this->db->executeStatement(
            'INSERT INTO corrida_tarea (codigo, inicio, fin, duracion_ms, resultado, error, resumen, quien)
             VALUES (:codigo, :inicio, :fin, :ms, :resultado, :error, :resumen, :quien)',
            [
                'codigo' => $tarea->value,
                'inicio' => self::fecha($inicio),
                'fin' => self::fecha($fin),
                'ms' => self::ms($inicio, $fin),
                'resultado' => $resultado,
                'error' => $error,
                'resumen' => $resumen,
                'quien' => $quien === null ? null : mb_substr($quien, 0, 180),
            ],
        );
        // De vez en cuando (no en cada corrida de las de cada minuto) se borra lo viejo.
        if (random_int(1, 50) === 1) {
            $this->db->executeStatement(
                'DELETE FROM corrida_tarea WHERE inicio < :antes',
                ['antes' => self::fecha(\DateTimeImmutable::createFromInterface($this->reloj->now())->modify('-' . self::HISTORIAL_DIAS . ' days'))],
            );
        }
    }

    /** La tabla existe (se recuerda solo el sí: el worker vive entre corridas y la migración puede llegar después). */
    private function hayHistorial(): bool
    {
        if ($this->hayHistorial) {
            return true;
        }
        $hay = (bool) $this->db->fetchOne("SELECT to_regclass('corrida_tarea') IS NOT NULL");
        if ($hay) {
            $this->hayHistorial = true;
        }

        return $hay;
    }

    private static function fecha(\DateTimeInterface $d): string
    {
        return $d->format('Y-m-d H:i:s');
    }

    private static function ms(\DateTimeInterface $inicio, \DateTimeInterface $fin): int
    {
        return max(0, (int) round(((float) $fin->format('U.u') - (float) $inicio->format('U.u')) * 1000));
    }
}
