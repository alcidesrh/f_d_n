<?php

declare(strict_types=1);

namespace App\Sincronizacion\Legado;

use App\Sincronizacion\Legado\Importacion\SondaLegado;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Contracts\Service\ResetInterface;

/**
 * Conexión propia de la sincronización al SQL Server del legado (ADR-042),
 * aparte de la de la migración. Su sesión lleva `CONTEXT_INFO 'FDNSYNC'`:
 * los triggers del legado no anotan lo que escribe FDN, así un cambio no
 * vuelve al sistema de donde salió.
 *
 * Habla UTF-8 con el servidor (`charset` de FreeTDS): sin conversiones a mano.
 *
 * Vive en el worker de FrankenPHP y en el ciclo: la conexión se suelta al
 * terminar cada petición (`reset`) y, si estuvo quieta, se comprueba antes de
 * usarla. Una conexión dblib caída no se recupera sola.
 *
 * Varias instancias de FDN pueden leer el mismo legado (ADR-084), cada una con
 * su nombre (`SINCRONIZACION_INSTANCIA`), que va en el `CONTEXT_INFO`: los
 * triggers anotan lo que escribe una a las demás. Solo la principal
 * (`sync_config.principal`) escribe en el legado; cualquier otra que lo
 * intente recibe `NoEsPrincipal`, también si olvidó el modo «solo traer».
 *
 * Con `SINCRONIZACION_SOLO_TRAER=1` (una instancia que solo lee, como un FDN
 * de desarrollo contra el legado de producción) solo escribe en su cola y en
 * su fila de instancia: nunca un boleto, un cliente, una encomienda ni la
 * configuración o el esquema de la sincronización.
 */
class ConexionLegado implements ResetInterface
{
    /** Segundos sin uso tras los que se comprueba la conexión antes de usarla. */
    private const COMPROBAR_TRAS = 5;

    /** Comienzo del `CONTEXT_INFO` de las escrituras de FDN ('FDNSYNC'); lo comparan los triggers. */
    public const MARCA = "0x46444E53594E43";

    /** Nombre de una instancia: minúsculas, dígitos, `-` y `_`; cabe en `sync_instancia.nombre`. */
    public const NOMBRE_INSTANCIA = '/^[a-z0-9][a-z0-9_-]{0,39}$/';

    /** Segundos que se recuerda cuál es la principal del legado. */
    private const RECORDAR_PRINCIPAL = 60;

    /** Tablas en que escribe una instancia «solo traer»: su cola y su fila. */
    public const TABLAS_SOLO_TRAER = ["sync_cola", "sync_instancia"];

    /**
     * Las opciones de sesión de cualquier cliente de SQL Server salvo FreeTDS,
     * que las deja apagadas: sin ellas no se puede escribir en una tabla con
     * un índice filtrado (el legado tiene uno en `boleto`), error 1934.
     */
    public const OPCIONES_SESION = "SET ANSI_NULLS ON; SET ANSI_PADDING ON; SET ANSI_WARNINGS ON; SET ARITHABORT ON;"
        . " SET CONCAT_NULL_YIELDS_NULL ON; SET QUOTED_IDENTIFIER ON; SET NUMERIC_ROUNDABORT OFF;";

    private ?\PDO $pdo = null;
    private int $ultimoUso = 0;

    /** @var array{0: ?string, 1: int}|null la principal según el legado y hasta cuándo vale */
    private ?array $principal = null;

    private bool $instalando = false;

    public function __construct(
        private readonly SondaLegado $sonda,
        #[Autowire(env: "systemfdn_host")] private readonly string $host,
        #[Autowire(env: "systemfdn_port")] private readonly string $port,
        #[Autowire(env: "systemfdn_dbname")] private readonly string $dbname,
        #[Autowire(env: "systemfdn_user")] private readonly string $usuario,
        #[Autowire(env: "systemfdn_password")] private readonly string $clave,
        #[Autowire(env: "bool:SINCRONIZACION_SOLO_TRAER")] public readonly bool $soloTraer = false,
        /** Nombre de esta instancia en `sync_instancia` del legado (ADR-084); vacío o no válido, no sincroniza. */
        #[Autowire(env: "SINCRONIZACION_INSTANCIA")] public readonly string $instancia = "",
    ) {}

    public static function nombreValido(string $nombre): bool
    {
        return preg_match(self::NOMBRE_INSTANCIA, $nombre) === 1;
    }

    /**
     * El `CONTEXT_INFO` de la sesión: 'FDNSYNC:' y el nombre de la instancia en
     * 40 caracteres (los triggers lo leen así). Sin nombre válido, 'FDNSYNC' a
     * secas: el legado no se lo anota a nadie, como en la versión 1.
     */
    public static function marca(string $instancia): string
    {
        return "0x" . strtoupper(bin2hex(self::nombreValido($instancia) ? "FDNSYNC:" . str_pad($instancia, 40) : "FDNSYNC"));
    }

    /**
     * En modo «solo traer», rechaza la sentencia que escriba en otra tabla que
     * su cola y su fila de instancia, o que cambie el esquema: instalar,
     * desinstalar y la configuración son de la principal.
     *
     * @throws \LogicException
     */
    public static function exigirSoloSync(string $sql): void
    {
        $sql = (string) preg_replace('/--[^\n]*/', '', $sql);
        if (preg_match('/\b(CREATE|ALTER|DROP|TRUNCATE|EXEC|EXECUTE|GRANT|REVOKE|DENY|sp_\w+)\b/i', $sql, $ddl) === 1) {
            throw new \LogicException("Sincronización en modo «solo traer»: no cambia el esquema del legado ({$ddl[1]}).");
        }
        preg_match_all('/\b(?:INSERT\s+(?:INTO\s+)?|UPDATE\s+(?:TOP\s*\(\s*\d+\s*\)\s*)?|DELETE\s+(?:TOP\s*\(\s*\d+\s*\)\s*)?(?:FROM\s+)?|MERGE\s+(?:INTO\s+)?)(?:\[?dbo\]?\.)?\[?(@?\w+)/i', $sql, $m);
        foreach ($m[1] as $tabla) {
            // `@ids`, variable de tabla.
            if (!in_array(strtolower($tabla), self::TABLAS_SOLO_TRAER, true) && !str_starts_with($tabla, "@")) {
                throw new \LogicException("Sincronización en modo «solo traer»: no se escribe en «{$tabla}» del legado.");
            }
        }
    }

    /**
     * La instancia principal según `sync_config` del legado; null si no hay
     * (sin instalar, o instalado con la versión 1). Se recuerda un minuto.
     */
    public function principal(bool $fresca = false): ?string
    {
        if (!$fresca && $this->principal !== null && $this->principal[1] > time()) {
            return $this->principal[0];
        }
        $nombre = null;
        // Por separado: si la columna no existe, la consulta que la nombra no compila.
        if ($this->valor("SELECT COL_LENGTH('dbo.sync_config', 'principal')") !== null) {
            $valor = $this->valor("SELECT principal FROM dbo.sync_config WHERE id = 1");
            $nombre = is_string($valor) && $valor !== "" ? $valor : null;
        }
        $this->principal = [$nombre, time() + self::RECORDAR_PRINCIPAL];

        return $nombre;
    }

    /**
     * Lo que hace la instalación: escribe allá aunque esta instancia aún no
     * sea la principal (va a serlo). En modo «solo traer» no cambia nada.
     *
     * @template T
     *
     * @param \Closure(): T $trabajo
     *
     * @return T
     */
    public function instalando(\Closure $trabajo): mixed
    {
        $this->instalando = true;
        try {
            return $trabajo();
        } finally {
            $this->instalando = false;
            $this->principal = null;
        }
    }

    /**
     * Una escritura en el legado: en «solo traer», solo en su cola y su fila;
     * si no, solo desde la principal.
     *
     * @throws \LogicException
     */
    private function exigirEscritura(string $sql): void
    {
        if ($this->soloTraer) {
            self::exigirSoloSync($sql);

            return;
        }
        if ($this->instalando) {
            return;
        }
        $principal = $this->principal();
        if ($principal === null || $principal !== $this->instancia) {
            throw new NoEsPrincipal($this->instancia, $principal);
        }
    }

    /**
     * @param array<string, mixed> $params
     *
     * @return list<array<string, mixed>>
     */
    public function filas(string $sql, array $params = []): array
    {
        $stmt = $this->pdo()->prepare($sql);
        $stmt->execute(self::parametros($params));

        return $stmt->fetchAll();
    }

    /**
     * @param array<string, mixed> $params
     *
     * @return array<string, mixed>|null
     */
    public function fila(string $sql, array $params = []): ?array
    {
        return $this->filas($sql, $params)[0] ?? null;
    }

    /** @param array<string, mixed> $params */
    public function valor(string $sql, array $params = []): mixed
    {
        $fila = $this->fila($sql, $params);

        return $fila === null ? null : reset($fila);
    }

    /**
     * @param array<string, mixed> $params
     *
     * @return int filas afectadas
     */
    public function ejecutar(string $sql, array $params = []): int
    {
        $this->exigirEscritura($sql);
        $stmt = $this->pdo()->prepare($sql);
        $stmt->execute(self::parametros($params));

        return $stmt->rowCount();
    }

    /**
     * INSERT de una fila; devuelve su id. Con `OUTPUT ... INTO` porque las
     * tablas con trigger no admiten `OUTPUT` a secas.
     *
     * @param array<string, mixed> $datos
     */
    public function insertar(string $tabla, array $datos): int
    {
        $this->exigirEscritura("INSERT INTO [{$tabla}]");
        $campos = implode(", ", array_map(static fn(string $c) => "[{$c}]", array_keys($datos)));
        $args = implode(", ", array_map(static fn(string $c) => ":{$c}", array_keys($datos)));
        $stmt = $this->pdo()->prepare(
            "SET NOCOUNT ON; DECLARE @ids TABLE (id BIGINT);
             INSERT INTO [{$tabla}] ({$campos}) OUTPUT INSERTED.id INTO @ids VALUES ({$args});
             SELECT id FROM @ids",
        );
        $stmt->execute(self::parametros($datos));
        // dblib entrega un resultado (vacío) por sentencia del lote: el id está en el último.
        do {
            $fila = $stmt->columnCount() > 0 ? $stmt->fetch() : false;
            if ($fila !== false) {
                return (int) reset($fila);
            }
        } while ($stmt->nextRowset());

        throw new \RuntimeException("El legado no devolvió el id de la fila insertada en {$tabla}.");
    }

    /**
     * @template T
     *
     * @param callable(self): T $operacion
     *
     * @return T
     */
    public function transaccion(callable $operacion): mixed
    {
        $pdo = $this->pdo();
        if ($pdo->inTransaction()) {
            // Anidada: es parte de la externa (un solo commit, un solo rollback).
            return $operacion($this);
        }
        $pdo->beginTransaction();
        try {
            $resultado = $operacion($this);
            $pdo->commit();

            return $resultado;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }

            throw $e;
        }
    }

    public function accesible(): bool
    {
        return $this->sonda->accesible();
    }

    /** Tras un error de conexión: la próxima operación abre otra. */
    public function cerrar(): void
    {
        $this->pdo = null;
    }

    public function reset(): void
    {
        $this->cerrar();
    }

    private function pdo(): \PDO
    {
        $ahora = time();
        if ($this->pdo !== null && $ahora - $this->ultimoUso >= self::COMPROBAR_TRAS && !$this->pdo->inTransaction()) {
            try {
                // Una conexión muerta a veces no lanza: devuelve vacío. Por eso se mira el 1.
                if ((int) $this->pdo->query("SELECT 1")->fetchColumn() !== 1) {
                    throw new \RuntimeException("La conexión al legado no respondió.");
                }
            } catch (\Throwable) {
                $this->pdo = null;
            }
        }
        $this->ultimoUso = $ahora;
        if ($this->pdo === null) {
            if (!$this->sonda->accesible()) {
                throw new \PDOException("El SQL Server del legado no responde en {$this->host}:{$this->port}.");
            }
            $pdo = new \PDO("dblib:host={$this->host}:{$this->port};dbname={$this->dbname};charset=UTF-8", $this->usuario, $this->clave);
            $pdo->setAttribute(\PDO::ATTR_ERRMODE, \PDO::ERRMODE_EXCEPTION);
            $pdo->setAttribute(\PDO::ATTR_DEFAULT_FETCH_MODE, \PDO::FETCH_ASSOC);
            $pdo->exec(self::OPCIONES_SESION);
            $pdo->prepare("SET CONTEXT_INFO " . self::marca($this->instancia))->execute();
            $this->pdo = $pdo;
        }

        return $this->pdo;
    }

    /**
     * @param array<string, mixed> $params
     *
     * @return array<string, mixed>
     */
    private static function parametros(array $params): array
    {
        foreach ($params as $k => $v) {
            $params[$k] = match (true) {
                is_bool($v) => $v ? 1 : 0,
                // ISO 8601 con la T: no depende del idioma ni del DATEFORMAT de la sesión.
                $v instanceof \DateTimeInterface => $v->format("Y-m-d\\TH:i:s"),
                default => $v,
            };
        }

        return $params;
    }
}
