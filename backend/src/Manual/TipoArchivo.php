<?php

declare(strict_types=1);

namespace App\Manual;

use App\Chat\Archivos;
use App\Entity\Enum\TipoRecursoManual;

/**
 * Qué es un archivo subido al manual, por su contenido y no por lo que diga
 * el navegador: video (MP4/MOV por la caja `ftyp`, WebM), presentación de
 * PowerPoint y, como en el chat (`Archivos::reconocer`), imágenes, PDF,
 * Word, Excel y texto. Lo demás no se acepta.
 */
final class TipoArchivo
{
    private const MB = 1024 * 1024;

    /** Marcas `ftyp` que no son video (imágenes HEIF/AVIF, audio). */
    private const NO_VIDEO = ["heic", "heix", "heim", "heis", "mif1", "msf1", "avif", "avis", "M4A ", "M4B ", "M4P "];

    public static function maximo(TipoRecursoManual $tipo): int
    {
        return match ($tipo) {
            TipoRecursoManual::Imagen => 20 * self::MB,
            TipoRecursoManual::Documento => 50 * self::MB,
            TipoRecursoManual::Video => 500 * self::MB,
        };
    }

    /**
     * `[tipo, mime, extensión, ancho, alto]` o null si no se acepta.
     *
     * @return array{TipoRecursoManual, string, string, ?int, ?int}|null
     */
    public static function reconocer(string $archivo, string $extensionCliente): ?array
    {
        $cabeza = (string) file_get_contents($archivo, false, null, 0, 16);
        if (strlen($cabeza) >= 12 && substr($cabeza, 4, 4) === "ftyp") {
            $marca = substr($cabeza, 8, 4);
            if (in_array($marca, self::NO_VIDEO, true)) {
                return null;
            }

            return $marca === "qt  "
                ? [TipoRecursoManual::Video, "video/quicktime", "mov", null, null]
                : [TipoRecursoManual::Video, "video/mp4", "mp4", null, null];
        }
        // Matroska y WebM comparten la cabecera EBML: solo WebM se reproduce en todos los navegadores.
        if (str_starts_with($cabeza, "\x1A\x45\xDF\xA3")) {
            return $extensionCliente === "webm" ? [TipoRecursoManual::Video, "video/webm", "webm", null, null] : null;
        }
        if (str_starts_with($cabeza, "PK\x03\x04") && $extensionCliente === "pptx") {
            return [TipoRecursoManual::Documento, "application/vnd.openxmlformats-officedocument.presentationml.presentation", "pptx", null, null];
        }

        $conocido = Archivos::reconocer($archivo, $extensionCliente);
        if ($conocido === null) {
            return null;
        }
        [$mime, $extension, $ancho, $alto] = $conocido;

        return [str_starts_with($mime, "image/") ? TipoRecursoManual::Imagen : TipoRecursoManual::Documento, $mime, $extension, $ancho, $alto];
    }
}
