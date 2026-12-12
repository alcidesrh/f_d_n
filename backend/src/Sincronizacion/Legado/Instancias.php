<?php

declare(strict_types=1);

namespace App\Sincronizacion\Legado;

/**
 * Las instancias de FDN que leen el mismo legado (ADR-084): cada una con su
 * cola en `sync_cola`, su fila en `sync_instancia` y su latido. La principal
 * (`sync_config.principal`) es la única que escribe allá y la registra la
 * instalación; las demás («solo traer») se dan de alta aquí y su cola empieza
 * en ese momento.
 *
 * La principal da de baja a la que pasa `DIAS_SIN_LATIDO` sin latido y borra
 * su cola por lotes: al volver tiene que rehacer su copia (`make copia-vps`).
 */
class Instancias
{
    /** Versión del esquema del legado que espera este código (`sync_config.version_esquema`). */
    public const VERSION_ESQUEMA = 2;

    public const DIAS_SIN_LATIDO = 3;

    /** Filas de la cola por sentencia al borrar: bajo el umbral de escalamiento de bloqueos de SQL Server (5.000). */
    public const LOTE_BORRADO = 2000;

    public function __construct(private readonly ConexionLegado $legado) {}

    public function nombre(): string
    {
        return $this->legado->instancia;
    }

    /** Versión del esquema en el legado: 0 sin instalar, 1 la de una sola cola (`sync_cambio`). */
    public function versionLegado(): int
    {
        $f = $this->legado->fila(
            "SELECT CASE WHEN OBJECT_ID('dbo.sync_config', 'U') IS NULL THEN 0 ELSE 1 END AS config,
                    CASE WHEN COL_LENGTH('dbo.sync_config', 'version_esquema') IS NULL THEN 0 ELSE 1 END AS version",
        ) ?? [];
        if ((int) ($f["config"] ?? 0) === 0) {
            return 0;
        }
        if ((int) ($f["version"] ?? 0) === 0) {
            return 1;
        }

        return (int) ($this->legado->valor("SELECT version_esquema FROM dbo.sync_config WHERE id = 1") ?? 1);
    }

    /**
     * Lo que impide a esta instancia sincronizar, en palabras; null si nada.
     * Lee el legado (y lo recuerda la conexión un minuto, la principal).
     */
    public function impedimento(): ?string
    {
        $yo = $this->nombre();
        if (!ConexionLegado::nombreValido($yo)) {
            return $yo === ""
                ? "Falta SINCRONIZACION_INSTANCIA: el nombre de esta instancia en el legado (p. ej. vps o laptop)."
                : "SINCRONIZACION_INSTANCIA («{$yo}») no es válida: minúsculas, dígitos, - y _, hasta 40.";
        }
        $version = $this->versionLegado();
        if ($version !== self::VERSION_ESQUEMA) {
            return $version < self::VERSION_ESQUEMA
                ? "El legado tiene la versión {$version} de la sincronización y este código espera la " . self::VERSION_ESQUEMA . ": instálela desde la principal (app:sincronizacion:instalar-legado)."
                : "El legado tiene la versión {$version} de la sincronización y este código espera la " . self::VERSION_ESQUEMA . ": actualice el código de esta instancia.";
        }
        $principal = $this->legado->principal(fresca: true);
        $fila = $this->fila($yo);
        if (!$this->legado->soloTraer) {
            if ($principal !== $yo) {
                return (new NoEsPrincipal($yo, $principal))->getMessage();
            }

            return $fila !== null && $fila["activa"] ? null : "La principal («{$yo}») no está activa en sync_instancia del legado: vuelva a instalar desde aquí.";
        }
        if ($principal === $yo) {
            return "Esta instancia («{$yo}») es la principal del legado: quite SINCRONIZACION_SOLO_TRAER, o instale desde la que deba serlo con --tomar-principal.";
        }
        if ($fila === null) {
            return "Esta instancia («{$yo}») no está dada de alta en el legado: app:sincronizacion:instancia alta (lo hace make copia-vps).";
        }
        if (!$fila["activa"]) {
            return "Esta instancia («{$yo}») está de baja en el legado" . ($fila["motivoBaja"] ? " ({$fila["motivoBaja"]})" : "") . ": su cola se borró. Rehaga la copia con make copia-vps, que la vuelve a dar de alta.";
        }

        return null;
    }

    /** @throws \RuntimeException si algo impide sincronizar */
    public function exigir(): void
    {
        if (($impedimento = $this->impedimento()) !== null) {
            throw new \RuntimeException($impedimento);
        }
    }

    public function esPrincipal(): bool
    {
        return !$this->legado->soloTraer && $this->nombre() !== "" && $this->legado->principal() === $this->nombre();
    }

    /** El latido de cada ciclo: la principal no la da de baja mientras late. */
    public function latido(): void
    {
        $this->legado->ejecutar(
            "UPDATE sync_instancia SET visto_en = GETDATE(), version_codigo = :v WHERE nombre = :n",
            ["v" => self::VERSION_ESQUEMA, "n" => $this->nombre()],
        );
    }

    /**
     * Alta de esta instancia «solo traer»: su cola empieza ahora, con lo que la
     * principal aún no procesó. Lo que tuviera de antes se borra.
     *
     * Para copiar la base de la principal (`make copia-vps`): alta primero y la
     * copia después. Lo que la principal procesó antes del alta ya está en la
     * copia; lo que no, está en esta cola. Algo puede venir dos veces, y traerlo
     * otra vez no cambia nada.
     *
     * @return array{borradas: int, heredadas: int} filas viejas de su cola que se
     *         borraron y pendientes de la principal que se le copiaron
     */
    public function alta(): array
    {
        $yo = $this->nombre();
        if (!$this->legado->soloTraer) {
            throw new \RuntimeException("La principal se registra al instalar (app:sincronizacion:instalar-legado). Una instancia que solo lee el legado necesita SINCRONIZACION_SOLO_TRAER=1.");
        }
        if (!ConexionLegado::nombreValido($yo)) {
            throw new \RuntimeException((string) $this->impedimento());
        }
        if (($version = $this->versionLegado()) !== self::VERSION_ESQUEMA) {
            throw new \RuntimeException("El legado tiene la versión {$version} de la sincronización y este código espera la " . self::VERSION_ESQUEMA . ": no se da de alta.");
        }
        $principal = $this->legado->principal(fresca: true);
        if ($principal === $yo) {
            throw new \RuntimeException("«{$yo}» es la principal del legado: no se da de alta como instancia que solo trae.");
        }
        // Sin anotarse nada mientras se vacía lo de antes.
        $this->legado->ejecutar("UPDATE sync_instancia SET activa = 0 WHERE nombre = :n", ["n" => $yo]);
        $borradas = $this->vaciar($yo);
        $this->legado->ejecutar(
            "IF EXISTS (SELECT 1 FROM sync_instancia WHERE nombre = :n1)
                UPDATE sync_instancia SET activa = 1, solo_traer = 1, alta = GETDATE(), visto_en = GETDATE(), version_codigo = :v1, baja_en = NULL, motivo_baja = NULL WHERE nombre = :n2
             ELSE
                INSERT INTO sync_instancia (nombre, activa, solo_traer, alta, visto_en, version_codigo) VALUES (:n3, 1, 1, GETDATE(), GETDATE(), :v2)",
            ["n1" => $yo, "n2" => $yo, "n3" => $yo, "v1" => self::VERSION_ESQUEMA, "v2" => self::VERSION_ESQUEMA],
        );
        // Después de activarla: lo que entre entretanto llega por los triggers y por aquí, dos veces.
        $heredadas = $principal === null ? 0 : $this->legado->ejecutar(
            "INSERT INTO sync_cola (instancia, tabla, registro_id)
             SELECT :yo, tabla, registro_id FROM sync_cola
              WHERE instancia = :principal AND procesado IS NULL
              GROUP BY tabla, registro_id",
            ["yo" => $yo, "principal" => $principal],
        );

        return ["borradas" => $borradas, "heredadas" => $heredadas];
    }

    /**
     * Baja de una instancia que solo trae (esta, o cualquiera desde la
     * principal): el legado deja de anotarle cambios y su cola se borra.
     *
     * @return int filas de su cola que se borraron
     */
    public function baja(?string $nombre, string $motivo): int
    {
        $nombre ??= $this->nombre();
        $principal = $this->legado->principal(fresca: true);
        if ($nombre === $principal) {
            throw new \RuntimeException("«{$nombre}» es la principal: no se da de baja (para quitar la sincronización: instalar-legado --desinstalar).");
        }
        if ($nombre !== $this->nombre() && !$this->esPrincipal()) {
            throw new \RuntimeException("Solo la principal da de baja a otra instancia.");
        }
        if ($this->fila($nombre) === null) {
            throw new \RuntimeException("No hay una instancia «{$nombre}» en el legado.");
        }
        $this->legado->ejecutar(
            "UPDATE sync_instancia SET activa = 0, baja_en = GETDATE(), motivo_baja = :m WHERE nombre = :n",
            ["m" => mb_substr($motivo, 0, 200), "n" => $nombre],
        );

        return $this->vaciar($nombre);
    }

    /**
     * La principal, en cada ciclo: da de baja a las que no laten hace
     * `DIAS_SIN_LATIDO` y borra un lote de la cola de cada una de baja.
     *
     * @return array{bajas: int, borradas: int}
     */
    public function purgar(): array
    {
        $bajas = $this->legado->ejecutar(
            "UPDATE sync_instancia SET activa = 0, baja_en = GETDATE(), motivo_baja = :m
              WHERE activa = 1 AND nombre <> :yo AND COALESCE(visto_en, alta) < DATEADD(day, -" . self::DIAS_SIN_LATIDO . ", GETDATE())",
            ["m" => "sin latido en " . self::DIAS_SIN_LATIDO . " días", "yo" => $this->nombre()],
        );
        $borradas = 0;
        foreach ($this->legado->filas("SELECT nombre FROM sync_instancia WHERE activa = 0") as $f) {
            $borradas += $this->borrarLote((string) $f["nombre"]);
        }

        return ["bajas" => $bajas, "borradas" => $borradas];
    }

    /**
     * Todas, con lo que espera en su cola.
     *
     * @return list<array{nombre: string, activa: bool, soloTraer: bool, principal: bool, alta: ?string, vistoEn: ?string, versionCodigo: ?int, bajaEn: ?string, motivoBaja: ?string, pendientes: int, conError: int, agotados: int, masViejo: ?string}>
     */
    public function lista(): array
    {
        $principal = $this->legado->principal(fresca: true);

        return array_map(static fn(array $f) => [
            "nombre" => (string) $f["nombre"],
            "activa" => (bool) $f["activa"],
            "soloTraer" => (bool) $f["solo_traer"],
            "principal" => $f["nombre"] === $principal,
            "alta" => $f["alta"] ?? null,
            "vistoEn" => $f["visto_en"] ?? null,
            "versionCodigo" => $f["version_codigo"] === null ? null : (int) $f["version_codigo"],
            "bajaEn" => $f["baja_en"] ?? null,
            "motivoBaja" => $f["motivo_baja"] ?? null,
            "pendientes" => (int) $f["pendientes"],
            "conError" => (int) $f["con_error"],
            "agotados" => (int) $f["agotados"],
            "masViejo" => $f["mas_viejo"] ?? null,
        ], $this->legado->filas(
            "SELECT i.nombre, i.activa, i.solo_traer, i.version_codigo, i.motivo_baja,
                    CONVERT(varchar(19), i.alta, 126) AS alta, CONVERT(varchar(19), i.visto_en, 126) AS visto_en,
                    CONVERT(varchar(19), i.baja_en, 126) AS baja_en,
                    COUNT(c.id) AS pendientes, COUNT(c.error) AS con_error,
                    SUM(CASE WHEN c.intentos >= :max THEN 1 ELSE 0 END) AS agotados,
                    CONVERT(varchar(19), MIN(c.creado), 126) AS mas_viejo
               FROM sync_instancia i
               LEFT JOIN sync_cola c ON c.instancia = i.nombre AND c.procesado IS NULL
              GROUP BY i.nombre, i.activa, i.solo_traer, i.version_codigo, i.motivo_baja, i.alta, i.visto_en, i.baja_en
              ORDER BY i.nombre",
            ["max" => ImportadorLegado::MAX_INTENTOS],
        ));
    }

    /** @return array{activa: bool, motivoBaja: ?string}|null */
    private function fila(string $nombre): ?array
    {
        $f = $this->legado->fila("SELECT activa, motivo_baja FROM sync_instancia WHERE nombre = :n", ["n" => $nombre]);

        return $f === null ? null : ["activa" => (bool) $f["activa"], "motivoBaja" => $f["motivo_baja"] ?? null];
    }

    /** Toda la cola de una instancia, por lotes. */
    private function vaciar(string $nombre): int
    {
        $total = 0;
        do {
            $total += $n = $this->borrarLote($nombre);
        } while ($n >= self::LOTE_BORRADO);

        return $total;
    }

    private function borrarLote(string $nombre): int
    {
        return $this->legado->ejecutar("DELETE TOP (" . self::LOTE_BORRADO . ") FROM sync_cola WHERE instancia = :n", ["n" => $nombre]);
    }
}
