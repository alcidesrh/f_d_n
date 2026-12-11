<?php

declare(strict_types=1);

namespace App\Manual;

use App\Entity\Enum\TipoRecursoManual;

/**
 * Contenido de un tutorial (puro, ADR-083): una lista de bloques en orden
 * que el frontend pinta con una plantilla fija.
 *
 * - `{ tipo: "texto", texto }`: párrafos separados por una línea en blanco;
 *   las líneas que empiezan con «- » son viñetas y con «1. », pasos. Admite
 *   `**negrita**` y enlaces `[texto](manual:12)` (a otra entrada) o
 *   `[texto](https://…)`. Nunca HTML: se pinta como texto.
 * - `{ tipo: "titulo", texto }`: un subtítulo dentro del tutorial.
 * - `{ tipo: "aviso", tono: info|consejo|advertencia, texto }`: un recuadro.
 * - `{ tipo: "imagen"|"video"|"documento", recurso: id, pie }`: un archivo
 *   de la biblioteca (`ManualRecurso`) del mismo tipo, con su pie opcional.
 */
final class Bloques
{
    public const MAXIMO = 200;
    public const TONOS = ["info", "consejo", "advertencia"];

    private const ARCHIVO = ["imagen" => TipoRecursoManual::Imagen, "video" => TipoRecursoManual::Video, "documento" => TipoRecursoManual::Documento];

    /**
     * Ids de los recursos a los que apuntan los bloques, sin validar el
     * resto: para cargarlos antes de `normalizar()`.
     *
     * @return list<int>
     */
    public static function recursos(mixed $bloques): array
    {
        if (!is_array($bloques)) {
            return [];
        }
        $ids = [];
        foreach ($bloques as $b) {
            $id = is_array($b) && isset(self::ARCHIVO[$b["tipo"] ?? ""]) ? ($b["recurso"] ?? null) : null;
            if (is_int($id) && $id > 0) {
                $ids[$id] = $id;
            }
        }

        return array_values($ids);
    }

    /**
     * La lista validada, con los textos limpios y solo los campos de cada tipo.
     *
     * @param array<int, TipoRecursoManual> $tipos el tipo de cada recurso que existe (al menos los referidos)
     *
     * @return list<array<string, mixed>>
     */
    public static function normalizar(mixed $bloques, array $tipos): array
    {
        if (!is_array($bloques) || !array_is_list($bloques)) {
            throw new ManualRechazado("El contenido debe ser una lista de bloques.", "bloques_invalidos");
        }
        if (count($bloques) > self::MAXIMO) {
            throw new ManualRechazado(sprintf("Un tutorial admite hasta %d bloques; divídalo en varios.", self::MAXIMO), "bloques_demasiados");
        }

        $resultado = [];
        foreach ($bloques as $i => $b) {
            $n = $i + 1;
            if (!is_array($b)) {
                throw new ManualRechazado("El bloque {$n} no es válido.", "bloque_invalido");
            }
            $tipo = is_string($b["tipo"] ?? null) ? $b["tipo"] : "";
            $resultado[] = match (true) {
                $tipo === "texto" => ["tipo" => "texto", "texto" => self::texto($b["texto"] ?? null, 20000, $n)],
                $tipo === "titulo" => ["tipo" => "titulo", "texto" => self::titulo($b["texto"] ?? null, $n)],
                $tipo === "aviso" => ["tipo" => "aviso", "tono" => self::tono($b["tono"] ?? null, $n), "texto" => self::texto($b["texto"] ?? null, 2000, $n)],
                isset(self::ARCHIVO[$tipo]) => ["tipo" => $tipo, "recurso" => self::recurso($b["recurso"] ?? null, self::ARCHIVO[$tipo], $tipos, $n), "pie" => self::pie($b["pie"] ?? null, $n)],
                default => throw new ManualRechazado("El bloque {$n} no es de un tipo conocido.", "bloque_tipo"),
            };
        }

        return $resultado;
    }

    /** Saltos de línea normalizados, sin espacios al final de cada línea ni más de una línea en blanco seguida. */
    private static function texto(mixed $valor, int $maximo, int $n): string
    {
        $texto = is_string($valor) ? str_replace(["\r\n", "\r"], "\n", $valor) : "";
        $texto = preg_replace('/[ \t]+$/m', "", $texto) ?? "";
        $texto = trim(preg_replace('/\n{3,}/', "\n\n", $texto) ?? "");
        if ($texto === "") {
            throw new ManualRechazado("El bloque {$n} está vacío: escriba algo o quítelo.", "bloque_vacio");
        }
        if (mb_strlen($texto) > $maximo) {
            throw new ManualRechazado("El bloque {$n} no puede pasar de {$maximo} caracteres.", "bloque_largo");
        }

        return $texto;
    }

    private static function titulo(mixed $valor, int $n): string
    {
        $titulo = Campos::linea($valor);
        if ($titulo === "") {
            throw new ManualRechazado("El subtítulo del bloque {$n} está vacío.", "bloque_vacio");
        }
        if (mb_strlen($titulo) > 160) {
            throw new ManualRechazado("El subtítulo del bloque {$n} no puede pasar de 160 caracteres.", "bloque_largo");
        }

        return $titulo;
    }

    private static function tono(mixed $valor, int $n): string
    {
        if (!is_string($valor) || !in_array($valor, self::TONOS, true)) {
            throw new ManualRechazado("El aviso del bloque {$n} no tiene un tono válido.", "bloque_tono");
        }

        return $valor;
    }

    /** @param array<int, TipoRecursoManual> $tipos */
    private static function recurso(mixed $valor, TipoRecursoManual $esperado, array $tipos, int $n): int
    {
        if (!is_int($valor) || !isset($tipos[$valor])) {
            throw new ManualRechazado("El bloque {$n} no tiene archivo: elija uno de la biblioteca.", "bloque_sin_archivo");
        }
        if ($tipos[$valor] !== $esperado) {
            $nombre = match ($esperado) {
                TipoRecursoManual::Imagen => "una imagen",
                TipoRecursoManual::Video => "un video",
                TipoRecursoManual::Documento => "un documento",
            };
            throw new ManualRechazado("El archivo del bloque {$n} no es {$nombre}.", "bloque_archivo_tipo");
        }

        return $valor;
    }

    private static function pie(mixed $valor, int $n): ?string
    {
        $pie = Campos::linea($valor);
        if (mb_strlen($pie) > 300) {
            throw new ManualRechazado("El pie del bloque {$n} no puede pasar de 300 caracteres.", "bloque_largo");
        }

        return $pie === "" ? null : $pie;
    }
}
