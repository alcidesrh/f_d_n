<?php

declare(strict_types=1);

namespace App\Sincronizacion;

use App\Sincronizacion\Legado\ConexionLegado;
use App\Sincronizacion\Legado\InstaladorLegado;
use App\Sincronizacion\Legado\Instancias;
use App\Sincronizacion\Legado\PrecomprasAnuladas;
use App\Sincronizacion\Nuevo\ExportadorCambios;
use Doctrine\DBAL\ArrayParameterType;
use Doctrine\DBAL\Connection;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * La sincronización vista desde la administración (ADR-042): el estado
 * completo, la configuración del servidor (sin secretos), lo que espera en
 * cada lado y las acciones que no son comandos largos (reintentar o
 * descartar cambios pendientes, qué hace el legado si FDN no responde).
 *
 * Lo del legado (`legado()`) va aparte: abre la conexión a SQL Server y
 * puede tardar o fallar sin dejar la pantalla vacía. Ahí están también las
 * instancias de FDN que leen el legado y lo que espera en la cola de cada una
 * (ADR-084).
 */
class AdministracionSincronizacion
{
    public function __construct(
        private readonly Connection $db,
        private readonly Interruptor $interruptor,
        private readonly ConexionLegado $legado,
        private readonly InstaladorLegado $instalador,
        private readonly Instancias $instancias,
        private readonly PrecomprasAnuladas $precompras,
        #[Autowire(env: 'SINCRONIZACION_URL_FDN')] private readonly string $urlFdn = '',
        #[Autowire(env: 'SINCRONIZACION_CLAVE')] private readonly string $clave = '',
        #[Autowire(env: 'default::SINCRONIZACION_USUARIO_LEGADO')] private readonly ?string $usuarioLegado = null,
        #[Autowire(env: 'systemfdn_host')] private readonly string $hostLegado = '',
        #[Autowire(env: 'systemfdn_dbname')] private readonly string $baseLegado = '',
        #[Autowire(env: 'default::GEOGRAFIA_ORIGEN_URL')] private readonly ?string $geografiaOrigen = null,
    ) {}

    /** @return array<string, mixed> */
    public function estado(): array
    {
        $instalada = $this->interruptor->instalada();

        return [
            'instalada' => $instalada,
            ...($instalada ? $this->interruptor->estado() : ['activo' => false, 'soloTraer' => $this->legado->soloTraer]),
            'configuracion' => [
                'soloTraer' => $this->legado->soloTraer,
                'instancia' => $this->legado->instancia,
                'instanciaValida' => ConexionLegado::nombreValido($this->legado->instancia),
                'urlFdn' => $this->urlFdn,
                'claveConfigurada' => $this->clave !== '',
                'usuarioLegado' => $this->usuarioLegado === null || $this->usuarioLegado === '' ? null : $this->usuarioLegado,
                'servidorLegado' => $this->hostLegado,
                'baseLegado' => $this->baseLegado,
                'geografiaOrigenConfigurado' => $this->geografiaOrigen !== null && $this->geografiaOrigen !== '',
            ],
            'pendientesAqui' => $instalada ? $this->resumenPendientes() : null,
            'precompras' => $this->precompras->contar(),
            'maxIntentos' => ExportadorCambios::MAX_INTENTOS,
        ];
    }

    /**
     * Lo que se ve del legado: si responde, su `sync_config` y lo que espera
     * allá. Nunca lanza: lo que falla va en `error`.
     *
     * @return array<string, mixed>
     */
    public function legado(): array
    {
        $inicio = microtime(true);
        try {
            if (!$this->legado->accesible()) {
                return ['accesible' => false, 'error' => 'El servidor del legado no responde.', 'ms' => self::ms($inicio)];
            }
            $instalado = (int) $this->legado->valor("SELECT CASE WHEN OBJECT_ID('dbo.sync_config') IS NULL THEN 0 ELSE 1 END") === 1;
            if (!$instalado) {
                return ['accesible' => true, 'instalado' => false, 'ms' => self::ms($inicio)];
            }
            $config = $this->legado->fila('SELECT activo, si_falla, fdn_url, CASE WHEN fdn_clave IS NULL THEN 0 ELSE 1 END AS clave FROM dbo.sync_config WHERE id = 1') ?? [];
            $version = $this->instancias->versionLegado();
            $instancias = [];
            if ($version >= Instancias::VERSION_ESQUEMA) {
                $instancias = $this->instancias->lista();
                $mia = array_values(array_filter($instancias, fn(array $i) => $i['nombre'] === $this->legado->instancia))[0] ?? null;
                $pendientes = ['total' => $mia['pendientes'] ?? 0, 'con_error' => $mia['conError'] ?? 0, 'mas_viejo' => $mia['masViejo'] ?? null];
            } else {
                // Versión 1: una sola cola, de quien la lea.
                $pendientes = $this->legado->fila("SELECT COUNT(*) AS total, SUM(CASE WHEN error IS NULL THEN 0 ELSE 1 END) AS con_error, CONVERT(varchar(19), MIN(creado), 126) AS mas_viejo FROM dbo.sync_cambio WHERE procesado IS NULL") ?? [];
            }
            $triggers = (int) $this->legado->valor("SELECT COUNT(*) FROM sys.triggers WHERE name LIKE 'trg_sync_%'");

            return [
                'accesible' => true,
                'instalado' => true,
                'activo' => (bool) ($config['activo'] ?? false),
                'siFalla' => $config['si_falla'] ?? 'permitir',
                'urlFdn' => $config['fdn_url'] ?? null,
                'claveConfigurada' => (bool) ($config['clave'] ?? false),
                'claveCoincide' => $this->clave !== '' && (bool) ($config['clave'] ?? false)
                    ? (bool) $this->legado->valor('SELECT CASE WHEN fdn_clave = :c THEN 1 ELSE 0 END FROM dbo.sync_config WHERE id = 1', ['c' => $this->clave])
                    : null,
                'triggers' => $triggers,
                'pendientes' => (int) ($pendientes['total'] ?? 0),
                'pendientesConError' => (int) ($pendientes['con_error'] ?? 0),
                'pendienteMasViejo' => isset($pendientes['mas_viejo']) ? (string) $pendientes['mas_viejo'] : null,
                'version' => $version,
                'versionCodigo' => Instancias::VERSION_ESQUEMA,
                'principal' => $this->legado->principal(),
                'instancia' => $this->legado->instancia,
                'instancias' => $instancias,
                'ms' => self::ms($inicio),
            ];
        } catch (\Throwable $e) {
            $this->legado->cerrar();

            return ['accesible' => false, 'error' => $e->getMessage(), 'ms' => self::ms($inicio)];
        }
    }

    /**
     * Los cambios de aquí que esperan ir al legado (`sync_cambio`).
     *
     * @return list<array{id: int, entidad: string, registroId: int, creadoEn: string, intentos: int, error: ?string, agotado: bool}>
     */
    public function pendientes(bool $soloConError = false, int $limite = 200): array
    {
        if (!$this->interruptor->instalada()) {
            return [];
        }

        return array_map(static fn(array $f) => [
            'id' => (int) $f['id'],
            'entidad' => (string) $f['entidad'],
            'registroId' => (int) $f['registro_id'],
            'creadoEn' => (new \DateTimeImmutable((string) $f['creado_en']))->format(DATE_ATOM),
            'intentos' => (int) $f['intentos'],
            'error' => $f['error'] ?? null,
            'agotado' => (int) $f['intentos'] >= ExportadorCambios::MAX_INTENTOS,
        ], $this->db->fetchAllAssociative(
            'SELECT id, entidad, registro_id, creado_en, intentos, error FROM sync_cambio
              WHERE procesado_en IS NULL AND (:conError = false OR error IS NOT NULL) ORDER BY id LIMIT :limite',
            ['conError' => $soloConError ? 'true' : 'false', 'limite' => max(1, min(1000, $limite))],
        ));
    }

    /**
     * Pone en cero los intentos de los pendientes (todos si `$ids` es null):
     * el próximo ciclo los vuelve a llevar, también los que se habían agotado.
     *
     * @param list<int>|null $ids
     */
    public function reintentar(?array $ids): int
    {
        return $this->db->executeStatement(
            'UPDATE sync_cambio SET intentos = 0 WHERE procesado_en IS NULL' . ($ids === null ? '' : ' AND id IN (:ids)'),
            $ids === null ? [] : ['ids' => $ids],
            $ids === null ? [] : ['ids' => ArrayParameterType::INTEGER],
        );
    }

    /**
     * Los da por procesados sin llevarlos: el legado no los recibe. Para un
     * cambio que ya no tiene sentido (el registro se borró, se corrigió a mano).
     *
     * @param list<int> $ids
     */
    public function descartar(array $ids, string $quien): int
    {
        if ($ids === []) {
            return 0;
        }

        return $this->db->executeStatement(
            "UPDATE sync_cambio SET procesado_en = NOW(), error = :nota WHERE procesado_en IS NULL AND id IN (:ids)",
            ['ids' => $ids, 'nota' => mb_substr('Descartado desde la administración por ' . $quien, 0, 500)],
            ['ids' => ArrayParameterType::INTEGER],
        );
    }

    /** Qué hace el legado si FDN no responde al apartar: `permitir` (vende igual) o `bloquear`. */
    public function siFalla(string $modo): void
    {
        $this->instalador->siFalla($modo);
    }

    /** @return array{total: int, conError: int, agotados: int, masViejo: ?string} */
    private function resumenPendientes(): array
    {
        $f = $this->db->fetchAssociative(
            'SELECT COUNT(*) AS total, COUNT(error) AS con_error, COUNT(*) FILTER (WHERE intentos >= :max) AS agotados, MIN(creado_en) AS mas_viejo
               FROM sync_cambio WHERE procesado_en IS NULL',
            ['max' => ExportadorCambios::MAX_INTENTOS],
        ) ?: [];

        return [
            'total' => (int) ($f['total'] ?? 0),
            'conError' => (int) ($f['con_error'] ?? 0),
            'agotados' => (int) ($f['agotados'] ?? 0),
            'masViejo' => isset($f['mas_viejo']) ? (new \DateTimeImmutable((string) $f['mas_viejo']))->format(DATE_ATOM) : null,
        ];
    }

    private static function ms(float $inicio): int
    {
        return (int) round((microtime(true) - $inicio) * 1000);
    }
}
