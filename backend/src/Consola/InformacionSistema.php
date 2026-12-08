<?php

declare(strict_types=1);

namespace App\Consola;

use Doctrine\DBAL\Connection;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpKernel\Kernel;

/**
 * Lo que la pantalla «Sistema» muestra del servidor: entorno, PHP, base de
 * datos (tamaño, conexiones, tablas más grandes) y las migraciones (las del
 * código contra las aplicadas). Solo lectura; lo que cambia algo son
 * comandos del catálogo (`OperacionesConsola`).
 */
class InformacionSistema
{
    private const EXTENSIONES = ['pdo_pgsql', 'pdo_dblib', 'intl', 'gd', 'zip', 'opcache', 'apcu', 'pcntl', 'sodium', 'xdebug'];

    public function __construct(
        private readonly Connection $db,
        #[Autowire('%kernel.environment%')] private readonly string $entorno,
        #[Autowire('%kernel.debug%')] private readonly bool $debug,
        #[Autowire('%kernel.project_dir%')] private readonly string $raiz,
    ) {}

    /** @return array<string, mixed> */
    public function resumen(): array
    {
        return [
            'aplicacion' => [
                'entorno' => $this->entorno,
                'debug' => $this->debug,
                'php' => PHP_VERSION,
                'symfony' => Kernel::VERSION,
                'zonaHoraria' => date_default_timezone_get(),
                'horaServidor' => (new \DateTimeImmutable())->format(DATE_ATOM),
                'memoriaLimite' => (string) ini_get('memory_limit'),
                'extensiones' => array_map(static fn(string $e) => ['nombre' => $e, 'cargada' => extension_loaded($e)], self::EXTENSIONES),
                'servidor' => PHP_SAPI,
            ],
            'base' => $this->base(),
            'migraciones' => $this->migraciones(),
        ];
    }

    /** @return array<string, mixed> */
    private function base(): array
    {
        $conexiones = [];
        foreach ($this->db->fetchAllAssociative(
            "SELECT COALESCE(state, 'otro') AS estado, COUNT(*) AS n FROM pg_stat_activity WHERE datname = current_database() GROUP BY 1 ORDER BY 2 DESC",
        ) as $f) {
            $conexiones[] = ['estado' => (string) $f['estado'], 'cantidad' => (int) $f['n']];
        }

        return [
            'version' => (string) $this->db->fetchOne('SHOW server_version'),
            'nombre' => (string) $this->db->fetchOne('SELECT current_database()'),
            'tamano' => (int) $this->db->fetchOne('SELECT pg_database_size(current_database())'),
            'conexiones' => $conexiones,
            'maxConexiones' => (int) $this->db->fetchOne('SHOW max_connections'),
            'tablas' => array_map(static fn(array $f) => [
                'tabla' => (string) $f['tabla'],
                'filas' => (int) $f['filas'],
                'tamano' => (int) $f['tamano'],
            ], $this->db->fetchAllAssociative(
                "SELECT c.relname AS tabla, GREATEST(c.reltuples, 0)::bigint AS filas, pg_total_relation_size(c.oid) AS tamano
                   FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
                  WHERE c.relkind IN ('r', 'p') AND n.nspname = 'public' AND NOT c.relispartition
                  ORDER BY pg_total_relation_size(c.oid) DESC LIMIT 20",
            )),
        ];
    }

    /**
     * Las migraciones del código (`migrations/Version*.php`) contra las
     * anotadas en `doctrine_migration_versions`.
     *
     * @return array<string, mixed>
     */
    private function migraciones(): array
    {
        $enCodigo = [];
        foreach (glob($this->raiz . '/migrations/Version*.php') ?: [] as $archivo) {
            $version = basename($archivo, '.php');
            $enCodigo[$version] = self::descripcion($archivo);
        }
        ksort($enCodigo);

        $aplicadas = [];
        $hayTabla = (bool) $this->db->fetchOne("SELECT to_regclass('doctrine_migration_versions') IS NOT NULL");
        if ($hayTabla) {
            foreach ($this->db->fetchAllAssociative('SELECT version, executed_at FROM doctrine_migration_versions') as $f) {
                $v = substr((string) $f['version'], (int) strrpos((string) $f['version'], '\\') + 1);
                $aplicadas[$v] = isset($f['executed_at']) ? (new \DateTimeImmutable((string) $f['executed_at']))->format(DATE_ATOM) : null;
            }
        }

        $pendientes = [];
        foreach ($enCodigo as $version => $descripcion) {
            if (!array_key_exists($version, $aplicadas)) {
                $pendientes[] = ['version' => $version, 'descripcion' => $descripcion];
            }
        }
        $ultimas = [];
        arsort($aplicadas);
        foreach (array_slice($aplicadas, 0, 10, true) as $version => $cuando) {
            $ultimas[] = ['version' => $version, 'descripcion' => $enCodigo[$version] ?? null, 'aplicada' => $cuando];
        }

        return [
            'enCodigo' => count($enCodigo),
            'aplicadas' => count($aplicadas),
            'pendientes' => $pendientes,
            'ultimas' => $ultimas,
            // Aplicadas que ya no están en el código: una base que vino de otra rama.
            'desconocidas' => array_values(array_diff(array_keys($aplicadas), array_keys($enCodigo))),
            'sinTabla' => !$hayTabla,
        ];
    }

    /** Lo que devuelve `getDescription()`, leído del archivo sin cargar la clase. */
    private static function descripcion(string $archivo): ?string
    {
        $codigo = (string) file_get_contents($archivo, length: 20_000);
        if (preg_match("/function getDescription\(\)[^{]*\{\s*return\s+(['\"])(.*?)\\1\s*;/s", $codigo, $m) !== 1) {
            return null;
        }

        return stripcslashes($m[2]);
    }
}
