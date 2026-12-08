<?php

declare(strict_types=1);

namespace App\Programador;

use Doctrine\DBAL\Connection;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Los ajustes de las tareas (`configuracion_tarea`) y el plan efectivo de
 * cada una. Por DBAL: lo leen el worker en cada tarea y el programador al
 * recargar su horario. Se recuerda unos segundos dentro del proceso.
 *
 * Sin la tabla (base sin la migración, como la de las pruebas, o un worker
 * que arrancó antes de migrar) todo queda como en el catálogo.
 */
class AjustesTareas
{
    private const VIGENCIA_S = 10.0;

    /** @var array<string, AjusteTarea>|null */
    private ?array $leidos = null;
    private float $leidosEn = 0.0;

    public function __construct(
        private readonly Connection $db,
        #[Autowire(env: 'PROGRAMADOR_HORA_REPORTES')] private readonly string $horaReportes = '06:00',
    ) {}

    public function horaReportes(): string
    {
        return $this->horaReportes;
    }

    public function plan(Tarea $tarea): PlanTarea
    {
        return PlanTarea::de($tarea, $this->horaReportes, $this->ajustes()[$tarea->value] ?? null);
    }

    /** @return array<string, PlanTarea> por código, en el orden del catálogo */
    public function planes(): array
    {
        $planes = [];
        foreach (Tarea::cases() as $tarea) {
            $planes[$tarea->value] = $this->plan($tarea);
        }

        return $planes;
    }

    public function ajuste(Tarea $tarea): ?AjusteTarea
    {
        return $this->ajustes()[$tarea->value] ?? null;
    }

    /** Un ajuste vacío (todo como en el catálogo) borra la fila. */
    public function guardar(Tarea $tarea, AjusteTarea $ajuste, string $quien): void
    {
        $this->exigirTabla();
        if ($ajuste->vacio()) {
            $this->restablecer($tarea);

            return;
        }
        $this->db->executeStatement(
            'INSERT INTO configuracion_tarea (codigo, activa, frecuencia, hora, tolerancia, parametros, cambiado_en, cambiado_por)
             VALUES (:codigo, :activa, :frecuencia, :hora, :tolerancia, :parametros, NOW(), :quien)
             ON CONFLICT (codigo) DO UPDATE SET activa = EXCLUDED.activa, frecuencia = EXCLUDED.frecuencia, hora = EXCLUDED.hora,
                 tolerancia = EXCLUDED.tolerancia, parametros = EXCLUDED.parametros, cambiado_en = EXCLUDED.cambiado_en, cambiado_por = EXCLUDED.cambiado_por',
            [
                'codigo' => $tarea->value,
                'activa' => $ajuste->activa ? 'true' : 'false',
                'frecuencia' => $ajuste->frecuencia,
                'hora' => $ajuste->hora,
                'tolerancia' => $ajuste->tolerancia,
                'parametros' => json_encode((object) $ajuste->parametros, JSON_THROW_ON_ERROR),
                'quien' => mb_substr($quien, 0, 180),
            ],
        );
        $this->leidos = null;
    }

    /** Vuelve a lo del catálogo (también la reanuda). */
    public function restablecer(Tarea $tarea): void
    {
        $this->exigirTabla();
        $this->db->executeStatement('DELETE FROM configuracion_tarea WHERE codigo = :codigo', ['codigo' => $tarea->value]);
        $this->leidos = null;
    }

    /**
     * Cambia cuando cambia cualquier ajuste: el programador la compara para
     * rehacer su horario sin reiniciarse (`RecargarPrograma`).
     */
    public function revision(): string
    {
        if (!$this->hayTabla()) {
            return '';
        }

        return (string) $this->db->fetchOne("SELECT COUNT(*) || ':' || COALESCE(MAX(cambiado_en)::text, '') FROM configuracion_tarea");
    }

    /** @return array<string, AjusteTarea> */
    private function ajustes(): array
    {
        $ahora = microtime(true);
        if ($this->leidos !== null && $ahora - $this->leidosEn < self::VIGENCIA_S) {
            return $this->leidos;
        }
        $leidos = [];
        if ($this->hayTabla()) {
            foreach ($this->db->fetchAllAssociative('SELECT * FROM configuracion_tarea') as $f) {
                $parametros = json_decode((string) ($f['parametros'] ?? '{}'), true);
                $leidos[(string) $f['codigo']] = new AjusteTarea(
                    (bool) $f['activa'],
                    $f['frecuencia'] ?? null,
                    $f['hora'] ?? null,
                    $f['tolerancia'] ?? null,
                    is_array($parametros) ? array_map('intval', $parametros) : [],
                    isset($f['cambiado_en']) ? (new \DateTimeImmutable((string) $f['cambiado_en']))->format(DATE_ATOM) : null,
                    $f['cambiado_por'] ?? null,
                );
            }
        }
        $this->leidosEn = $ahora;

        return $this->leidos = $leidos;
    }

    /** Sin provocar un error: dentro de una transacción de PostgreSQL la dejaría inservible. */
    private function hayTabla(): bool
    {
        return (bool) $this->db->fetchOne("SELECT to_regclass('configuracion_tarea') IS NOT NULL");
    }

    private function exigirTabla(): void
    {
        if (!$this->hayTabla()) {
            throw new AjusteTareaInvalido('Falta la tabla configuracion_tarea: aplique las migraciones pendientes (Sistema › Base de datos).', 'tabla');
        }
    }
}
