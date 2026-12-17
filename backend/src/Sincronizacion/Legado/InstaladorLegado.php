<?php

declare(strict_types=1);

namespace App\Sincronizacion\Legado;

use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Instala o quita en el SQL Server del legado las tablas `sync_*` y los
 * triggers que anotan sus cambios y protegen lo que nació aquí
 * (`sql/instalar.sql`, `sql/triggers.sql`, `sql/desinstalar.sql`).
 *
 * Instala la principal (ADR-084): queda registrada en `sync_instancia` antes
 * de los triggers, la cola única de la versión 1 (`sync_cambio`) pasa a la
 * suya, y al terminar `sync_config` dice quién es la principal, la versión
 * del esquema y cómo llamarla (URL y clave: el bundle del legado lo lee de
 * ahí). Una instancia «solo traer» no instala: se da de alta (`Instancias`).
 */
class InstaladorLegado
{
    /** Lo que espera cada sentencia de la instalación por un bloqueo (los triggers piden la tabla entera un instante). */
    private const ESPERA_BLOQUEO_MS = 10000;

    public function __construct(
        private readonly ConexionLegado $legado,
        #[Autowire(env: "SINCRONIZACION_URL_FDN")] private readonly string $urlFdn = "",
        #[Autowire(env: "SINCRONIZACION_CLAVE")] private readonly string $clave = "",
    ) {}

    /**
     * @param bool $tomarPrincipal pasar a ser la principal aunque el legado tenga otra (la otra queda «solo traer»)
     *
     * @return int lotes ejecutados
     */
    public function instalar(bool $tomarPrincipal = false): int
    {
        $yo = $this->legado->instancia;
        $anterior = $this->exigirPrincipal($tomarPrincipal, "instala");
        if ($this->urlFdn === "" || $this->clave === "") {
            throw new \RuntimeException("Faltan SINCRONIZACION_URL_FDN o SINCRONIZACION_CLAVE: la principal las deja en sync_config para que el legado la llame, y vacías la dejarían sin llamar.");
        }

        return $this->conEspera(function () use ($yo, $anterior): int {
            $lotes = $this->ejecutar(__DIR__ . "/sql/instalar.sql");
            // Antes de los triggers: desde el primer cambio que anoten, la principal tiene su cola.
            $this->legado->ejecutar(
                "IF EXISTS (SELECT 1 FROM sync_instancia WHERE nombre = :n1)
                    UPDATE sync_instancia SET activa = 1, solo_traer = 0, visto_en = GETDATE(), version_codigo = :v1, baja_en = NULL, motivo_baja = NULL WHERE nombre = :n2
                 ELSE
                    INSERT INTO sync_instancia (nombre, activa, solo_traer, alta, visto_en, version_codigo) VALUES (:n3, 1, 0, GETDATE(), GETDATE(), :v2)",
                ["n1" => $yo, "n2" => $yo, "n3" => $yo, "v1" => Instancias::VERSION_ESQUEMA, "v2" => Instancias::VERSION_ESQUEMA],
            );
            if ($anterior !== null && $anterior !== $yo) {
                $this->legado->ejecutar("UPDATE sync_instancia SET solo_traer = 1 WHERE nombre = :n", ["n" => $anterior]);
            }
            $lotes += $this->ejecutar(__DIR__ . "/sql/triggers.sql");
            $this->pasarColaUnica($yo);
            $this->legado->ejecutar(
                "UPDATE sync_config SET fdn_url = :url, fdn_clave = :clave, principal = :yo, version_esquema = :v WHERE id = 1",
                ["url" => rtrim($this->urlFdn, "/"), "clave" => $this->clave, "yo" => $yo, "v" => Instancias::VERSION_ESQUEMA],
            );

            return $lotes;
        });
    }

    /** Qué hace el legado si FDN no responde al apartar: `permitir` (vende igual; defecto) o `bloquear` (no vende). Solo la principal. */
    public function siFalla(string $modo): void
    {
        if (!in_array($modo, ["bloquear", "permitir"], true)) {
            throw new \InvalidArgumentException("Modo desconocido: {$modo} (bloquear o permitir).");
        }
        $this->legado->ejecutar("UPDATE sync_config SET si_falla = :m WHERE id = 1", ["m" => $modo]);
    }

    /**
     * Quita todo del legado, también las colas de las demás instancias. Solo
     * la principal, o cualquiera si el legado no tiene principal.
     *
     * @return int lotes ejecutados
     */
    public function desinstalar(): int
    {
        $this->exigirPrincipal(false, "desinstala");

        return $this->conEspera(fn(): int => $this->ejecutar(__DIR__ . "/sql/desinstalar.sql"));
    }

    /** @return list<string> los lotes del script, separados por `GO` como en sqlcmd */
    public static function lotes(string $sql): array
    {
        return array_values(array_filter(
            array_map(trim(...), preg_split('/^\s*GO\s*$/mi', $sql) ?: []),
            static fn(string $lote) => trim((string) preg_replace('/^\s*--.*$/m', "", $lote)) !== "",
        ));
    }

    /**
     * Esta instancia puede instalar o desinstalar: tiene nombre, no es «solo
     * traer» y es la principal (o el legado no tiene, o la toma).
     *
     * @return ?string la principal que había
     */
    private function exigirPrincipal(bool $tomar, string $verbo): ?string
    {
        $yo = $this->legado->instancia;
        if ($this->legado->soloTraer) {
            throw new \RuntimeException("Esta instancia solo trae del legado (SINCRONIZACION_SOLO_TRAER): no {$verbo} allá; eso lo hace la principal. Para empezar a leer: app:sincronizacion:instancia alta.");
        }
        if (!ConexionLegado::nombreValido($yo)) {
            throw new \RuntimeException($yo === "" ? "Falta SINCRONIZACION_INSTANCIA: el nombre de esta instancia en el legado (p. ej. vps)." : "SINCRONIZACION_INSTANCIA («{$yo}») no es válida: minúsculas, dígitos, - y _, hasta 40.");
        }
        $principal = $this->legado->principal(fresca: true);
        if ($principal !== null && $principal !== $yo && !$tomar) {
            throw new \RuntimeException("La principal del legado es «{$principal}», no esta («{$yo}»): solo ella {$verbo}." . ($verbo === "instala" ? " Para que esta pase a serlo: --tomar-principal (la otra queda como «solo traer»)." : ""));
        }

        return $principal;
    }

    /**
     * La cola única de la versión 1 pasa a la de la principal: lo pendiente
     * no se pierde (lo procesado sobra). Los triggers ya anotan en `sync_cola`.
     */
    private function pasarColaUnica(string $principal): void
    {
        if ((int) $this->legado->valor("SELECT CASE WHEN OBJECT_ID('dbo.sync_cambio', 'U') IS NULL THEN 0 ELSE 1 END") === 1) {
            $this->legado->transaccion(static function (ConexionLegado $l) use ($principal) {
                $l->ejecutar(
                    "INSERT INTO dbo.sync_cola (instancia, tabla, registro_id, creado, intentos, error)
                     SELECT :p, tabla, registro_id, creado, intentos, error FROM dbo.sync_cambio WHERE procesado IS NULL ORDER BY id",
                    ["p" => $principal],
                );
                $l->ejecutar("DROP TABLE dbo.sync_cambio");
            });
        }
        $this->legado->ejecutar("IF OBJECT_ID('dbo.sync_cambio_id', 'SO') IS NOT NULL DROP SEQUENCE dbo.sync_cambio_id");
    }

    /**
     * @template T
     *
     * @param \Closure(): T $trabajo
     *
     * @return T
     */
    private function conEspera(\Closure $trabajo): mixed
    {
        return $this->legado->instalando(function () use ($trabajo) {
            $this->legado->ejecutar("SET LOCK_TIMEOUT " . self::ESPERA_BLOQUEO_MS);
            try {
                return $trabajo();
            } finally {
                try {
                    $this->legado->ejecutar("SET LOCK_TIMEOUT -1");
                } catch (\Throwable) {
                    // Sin conexión no hay sesión que devolver a como estaba.
                    $this->legado->cerrar();
                }
            }
        });
    }

    private function ejecutar(string $archivo): int
    {
        $lotes = self::lotes((string) file_get_contents($archivo));
        foreach ($lotes as $lote) {
            $this->legado->ejecutar($lote);
        }

        return count($lotes);
    }
}
