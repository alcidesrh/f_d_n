<?php

declare(strict_types=1);

namespace App\Sincronizacion;

use App\Sincronizacion\Legado\ConexionLegado;
use App\Sincronizacion\Legado\Instancias;
use App\Sincronizacion\Legado\NoEsPrincipal;
use App\Sincronizacion\Nuevo\ClientesLocales;
use Doctrine\DBAL\Connection;

/**
 * El interruptor de la sincronización (ADR-042). Vive en `sync_estado` y, en
 * la principal, se copia a `sync_config` del legado, que es lo que lee su
 * bundle: un solo interruptor para los dos sistemas.
 *
 * Al encenderlo, el legado tiene que responder (si no, el legado seguiría
 * vendiendo sin avisar) y esta instancia tiene que poder sincronizar
 * (`Instancias::impedimento`). Al apagarlo se apaga aquí aunque el legado no
 * responda, y se avisa.
 *
 * En una instancia que no es la principal (ADR-084), sea «solo traer»
 * (`SINCRONIZACION_SOLO_TRAER`) o no, el interruptor es solo de aquí: el del
 * legado es el de la principal, y nada de aquí lo toca.
 *
 * Apagada, el legado no da los ids de los clientes de aquí: al encender se
 * llevan allá y toman el suyo (`ClientesLocales`).
 */
class Interruptor
{
    /** La tabla existe (se recuerda solo el sí: el worker vive entre peticiones). */
    private ?bool $hayTabla = null;

    public function __construct(
        private readonly Connection $db,
        private readonly ConexionLegado $legado,
        private readonly ClientesLocales $locales,
        private readonly Instancias $instancias,
    ) {}

    /** Sin la tabla (base sin la migración, como la de las pruebas), apagada. */
    public function activo(): bool
    {
        // Sin provocar un error: dentro de una transacción de PostgreSQL la dejaría inservible.
        $this->hayTabla ??= (bool) $this->db->fetchOne("SELECT to_regclass('sync_estado') IS NOT NULL");
        if (!$this->hayTabla) {
            $this->hayTabla = null;

            return false;
        }

        return (bool) $this->db->fetchOne("SELECT activo FROM sync_estado WHERE id = 1");
    }

    /** ¿Están las tablas de la sincronización? Las pruebas corren sin ellas. */
    public function instalada(): bool
    {
        return (bool) $this->db->fetchOne("SELECT to_regclass('sync_estado') IS NOT NULL");
    }

    public function soloTraer(): bool
    {
        return $this->legado->soloTraer;
    }

    /**
     * @return array{activo: bool, soloTraer: bool, cambiadoEn: ?string, cambiadoPor: ?string, ultimoCicloEn: ?string, ultimoCiclo: ?array<string, mixed>, ultimoError: ?string, pendientes: int, barridoEn: ?string, salidasSinTraer: ?array<string, mixed>}
     */
    public function estado(): array
    {
        $fila = $this->db->fetchAssociative("SELECT * FROM sync_estado WHERE id = 1") ?: [];

        return [
            "activo" => (bool) ($fila["activo"] ?? false),
            "soloTraer" => $this->legado->soloTraer,
            "cambiadoEn" => self::iso($fila["cambiado_en"] ?? null),
            "cambiadoPor" => $fila["cambiado_por"] ?? null,
            "ultimoCicloEn" => self::iso($fila["ultimo_ciclo_en"] ?? null),
            "ultimoCiclo" => isset($fila["ultimo_ciclo"]) ? json_decode((string) $fila["ultimo_ciclo"], true) : null,
            "ultimoError" => $fila["ultimo_error"] ?? null,
            "pendientes" => (int) $this->db->fetchOne("SELECT COUNT(*) FROM sync_cambio WHERE procesado_en IS NULL"),
            "barridoEn" => self::iso($fila["barrido_en"] ?? null),
            "salidasSinTraer" => isset($fila["salidas_sin_traer"]) ? json_decode((string) $fila["salidas_sin_traer"], true) : null,
        ];
    }

    /**
     * @return ?string aviso para quien lo cambió (el legado no respondió al apagar,
     *                 o quedaron clientes de aquí sin llevar allá al encender)
     *
     * @throws \RuntimeException al encender si el legado no responde
     */
    public function cambiar(bool $activo, string $quien): ?string
    {
        $aviso = null;
        if ($activo) {
            try {
                $impedimento = $this->instancias->impedimento();
            } catch (\Throwable $e) {
                $this->legado->cerrar();

                throw new \RuntimeException("No se pudo encender: el legado no respondió (" . $e->getMessage() . ").", 0, $e);
            }
            if ($impedimento !== null) {
                throw new \RuntimeException("No se puede encender: {$impedimento}");
            }
        }
        if (!$this->legado->soloTraer) {
            try {
                $this->legado->ejecutar(
                    "UPDATE sync_config SET activo = :activo, cambiado_en = GETDATE() WHERE id = 1",
                    ["activo" => $activo],
                );
            } catch (NoEsPrincipal $e) {
                // Apagar una instancia que no es la principal no toca el legado.
                $aviso = "Apagada aquí; el interruptor del legado es el de la principal y no se tocó.";
            } catch (\Throwable $e) {
                $this->legado->cerrar();
                if ($activo) {
                    throw new \RuntimeException("No se pudo encender en el legado: " . $e->getMessage(), 0, $e);
                }
                $aviso = "Apagada aquí, pero el legado no respondió: sigue encendida allá hasta que responda (" . $e->getMessage() . ").";
            }
        }
        $this->db->executeStatement(
            "UPDATE sync_estado SET activo = :activo, cambiado_en = NOW(), cambiado_por = :quien WHERE id = 1",
            ["activo" => $activo ? "true" : "false", "quien" => mb_substr($quien, 0, 180)],
        );
        if (!$activo) {
            $this->locales->alinearSecuencia();

            return $aviso;
        }

        return $this->llevarClientes();
    }

    /** Los que queden los lleva el ciclo, que no trae nada hasta entonces. */
    private function llevarClientes(): ?string
    {
        try {
            $quedan = $this->locales->realinear();
        } catch (\Throwable $e) {
            $this->legado->cerrar();

            return "Encendida, pero faltan clientes de aquí por llevar al legado: " . $e->getMessage();
        }

        return $quedan > 0 ? "Encendida, con {$quedan} clientes de aquí sin llevar al legado." : null;
    }

    /** @param array<string, mixed> $resumen */
    public function anotarCiclo(array $resumen, ?string $error): void
    {
        $this->db->executeStatement(
            "UPDATE sync_estado SET ultimo_ciclo_en = NOW(), ultimo_ciclo = :resumen, ultimo_error = :error WHERE id = 1",
            ["resumen" => json_encode($resumen, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), "error" => $error],
        );
    }

    /** @param array<string, mixed> $resumen lo que devolvió `ImportadorLegado::barrerSalidas` */
    public function anotarBarrido(array $resumen): void
    {
        $this->db->executeStatement(
            "UPDATE sync_estado SET barrido_en = NOW(), salidas_sin_traer = :resumen WHERE id = 1",
            ["resumen" => json_encode($resumen, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR)],
        );
    }

    private static function iso(?string $fecha): ?string
    {
        return $fecha === null ? null : (new \DateTimeImmutable($fecha))->format(\DATE_ATOM);
    }
}
