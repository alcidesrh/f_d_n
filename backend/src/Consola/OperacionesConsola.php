<?php

declare(strict_types=1);

namespace App\Consola;

use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Messenger\Stamp\TransportNamesStamp;

/**
 * Los comandos que se piden desde la administración (`operacion_consola`):
 * quién pidió qué, con qué parámetros, en qué va y lo que escribió. Se corren
 * en el worker de tareas pesadas (`EjecutarComandoHandler`), uno por comando
 * a la vez.
 *
 * Estados: `en_cola` → `corriendo` → `ok` | `error`; `cancelada` si se quitó
 * antes de empezar; `interrumpida` si el worker murió a medias.
 */
class OperacionesConsola
{
    public const COLA = 'pesadas';
    public const VIVAS = ['en_cola', 'corriendo'];

    public function __construct(
        private readonly Connection $db,
        private readonly MessageBusInterface $bus,
    ) {}

    /**
     * @param array<string, mixed> $valores
     *
     * @throws ComandoRechazado
     */
    public function solicitar(string $comando, array $valores, string $quien): int
    {
        $c = CatalogoComandos::buscar($comando) ?? throw new ComandoRechazado(sprintf('«%s» no está en el catálogo de la administración.', $comando), 'comando_inexistente', 404);
        CatalogoComandos::argumentos($c, $valores);
        if (!$this->hayTabla()) {
            throw new ComandoRechazado('Falta la tabla operacion_consola: aplique las migraciones pendientes desde la consola del servidor (make migraciones).', 'sin_tabla', 503);
        }
        $this->marcarInterrumpidas();
        $viva = $this->db->fetchOne('SELECT id FROM operacion_consola WHERE comando = :c AND estado IN (:vivas) LIMIT 1', ['c' => $comando, 'vivas' => self::VIVAS], ['vivas' => ArrayParameterType::STRING]);
        if ($viva !== false) {
            throw new ComandoRechazado(sprintf('«%s» ya está en cola o corriendo (operación %d).', $c->titulo, $viva), 'comando_ocupado', 409, ['operacion' => (int) $viva]);
        }
        $id = (int) $this->db->fetchOne(
            'INSERT INTO operacion_consola (comando, tema, parametros, estado, solicitado_por, solicitado_en)
             VALUES (:comando, :tema, :parametros, \'en_cola\', :quien, NOW()) RETURNING id',
            ['comando' => $comando, 'tema' => $c->tema->value, 'parametros' => json_encode((object) $valores, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), 'quien' => mb_substr($quien, 0, 180)],
        );
        $this->bus->dispatch(new EjecutarComando($id), [new TransportNamesStamp([self::COLA])]);

        return $id;
    }

    /** Solo una que no ha empezado. */
    public function cancelar(int $id, string $quien): bool
    {
        return $this->db->executeStatement(
            "UPDATE operacion_consola SET estado = 'cancelada', fin = NOW(), salida = :nota WHERE id = :id AND estado = 'en_cola'",
            ['id' => $id, 'nota' => 'Cancelada por ' . $quien . ' antes de empezar.'],
        ) > 0;
    }

    /** @return list<array<string, mixed>> las últimas, sin la salida */
    public function listar(?Tema $tema = null, int $limite = 30): array
    {
        if (!$this->hayTabla()) {
            return [];
        }
        $this->marcarInterrumpidas();
        $filas = $this->db->fetchAllAssociative(
            'SELECT id, comando, tema, parametros, estado, codigo_salida, solicitado_por, solicitado_en, inicio, fin
               FROM operacion_consola WHERE (CAST(:tema AS TEXT) IS NULL OR tema = :tema) ORDER BY id DESC LIMIT :limite',
            ['tema' => $tema?->value, 'limite' => max(1, min(200, $limite))],
        );

        return array_map(self::fila(...), $filas);
    }

    /** @return array<string, mixed>|null con la salida */
    public function ver(int $id): ?array
    {
        if (!$this->hayTabla()) {
            return null;
        }
        $f = $this->db->fetchAssociative('SELECT * FROM operacion_consola WHERE id = :id', ['id' => $id]);

        return $f === false ? null : [...self::fila($f), 'salida' => (string) ($f['salida'] ?? '')];
    }

    /**
     * Toma la operación para correrla: solo si sigue en cola (un mensaje
     * repetido o una cancelada no corren).
     */
    public function tomar(int $id): ?string
    {
        $f = $this->db->fetchAssociative(
            "UPDATE operacion_consola SET estado = 'corriendo', inicio = NOW() WHERE id = :id AND estado = 'en_cola' RETURNING comando, parametros",
            ['id' => $id],
        );
        if ($f === false) {
            // Un mensaje que vuelve tras morir el worker: la que quedó corriendo no se repite.
            $this->db->executeStatement(
                "UPDATE operacion_consola SET estado = 'interrumpida', fin = NOW() WHERE id = :id AND estado = 'corriendo'",
                ['id' => $id],
            );

            return null;
        }

        return (string) $f['comando'];
    }

    /** @return array<string, mixed> */
    public function parametros(int $id): array
    {
        $json = $this->db->fetchOne('SELECT parametros FROM operacion_consola WHERE id = :id', ['id' => $id]);
        $valores = is_string($json) ? json_decode($json, true) : null;

        return is_array($valores) ? $valores : [];
    }

    public function terminar(int $id, int $codigo, string $salida): void
    {
        $this->db->executeStatement(
            'UPDATE operacion_consola SET estado = :estado, codigo_salida = :codigo, salida = :salida, fin = NOW() WHERE id = :id',
            ['id' => $id, 'estado' => $codigo === 0 ? 'ok' : 'error', 'codigo' => $codigo, 'salida' => $salida],
        );
    }

    /** Las que llevan más de 6 horas corriendo: el worker murió (se reinicia cada hora). */
    private function marcarInterrumpidas(): void
    {
        $this->db->executeStatement("UPDATE operacion_consola SET estado = 'interrumpida', fin = NOW() WHERE estado = 'corriendo' AND inicio < NOW() - INTERVAL '6 hours'");
    }

    private function hayTabla(): bool
    {
        return (bool) $this->db->fetchOne("SELECT to_regclass('operacion_consola') IS NOT NULL");
    }

    /**
     * @param array<string, mixed> $f
     *
     * @return array<string, mixed>
     */
    private static function fila(array $f): array
    {
        $fecha = static fn(mixed $v) => is_string($v) ? (new \DateTimeImmutable($v))->format(DATE_ATOM) : null;
        $parametros = is_string($f['parametros'] ?? null) ? json_decode($f['parametros'], true) : [];
        $c = CatalogoComandos::buscar((string) $f['comando']);

        return [
            'id' => (int) $f['id'],
            'comando' => (string) $f['comando'],
            'titulo' => $c?->titulo ?? (string) $f['comando'],
            'tema' => (string) $f['tema'],
            'parametros' => is_array($parametros) ? $parametros : [],
            'estado' => (string) $f['estado'],
            'codigoSalida' => isset($f['codigo_salida']) ? (int) $f['codigo_salida'] : null,
            'solicitadoPor' => $f['solicitado_por'] ?? null,
            'solicitadoEn' => $fecha($f['solicitado_en'] ?? null),
            'inicio' => $fecha($f['inicio'] ?? null),
            'fin' => $fecha($f['fin'] ?? null),
        ];
    }
}
