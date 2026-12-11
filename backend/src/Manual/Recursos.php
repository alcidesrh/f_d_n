<?php

declare(strict_types=1);

namespace App\Manual;

use App\Chat\Archivos;
use App\Entity\Enum\TipoRecursoManual;
use App\Entity\ManualRecurso;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\HttpFoundation\File\UploadedFile;

/**
 * Archivos de la biblioteca del manual en disco (`MANUAL_ARCHIVOS_DIR`).
 *
 * Un video pasa de lo que PHP recibe en una sola petición, así que todo se
 * sube por partes de hasta `PARTE` bytes: el navegador elige un id de subida
 * y manda cada trozo con su posición (`desde`); se van juntando en
 * `subidas/` y, con el último, se reconoce el tipo por el contenido
 * (`TipoArchivo`) y se registra. Una parte fuera de lugar responde 409 con
 * lo recibido, para seguir desde ahí. Las subidas abandonadas se borran
 * al día siguiente, al empezar otra.
 *
 * Se sirven por una URL firmada que vence (como los del chat): `<img>` y
 * `<video>` no llevan el Bearer, y la misma URL dura 6 horas para que el
 * navegador la guarde.
 */
final class Recursos
{
    public const PARTE = 8 * 1024 * 1024;
    public const MAX_BYTES = 500 * 1024 * 1024;

    private const VENTANA = 6 * 3600;
    private const VIGENCIA_VENTANAS = 5;
    private const SUBIDA_VENCE = 24 * 3600;

    public function __construct(
        private readonly EntityManagerInterface $em,
        #[Autowire(env: "MANUAL_ARCHIVOS_DIR")] private readonly string $directorio,
        #[Autowire("%kernel.secret%")] private readonly string $secreto,
    ) {}

    /**
     * Junta una parte de la subida `$subida` (32 hexadecimales). Devuelve lo
     * recibido hasta ahora y, con la última parte, el recurso ya registrado.
     *
     * @return array{recibidos: int, recurso: ?ManualRecurso}
     */
    public function recibirParte(Usuario $autor, string $subida, int $desde, int $total, string $nombre, UploadedFile $parte): array
    {
        if (!preg_match('/^[0-9a-f]{32}$/', $subida)) {
            throw new ManualRechazado("Subida no válida.", "subida_invalida");
        }
        if ($total <= 0 || $total > self::MAX_BYTES) {
            throw new ManualRechazado("El archivo no puede pasar de 500 MB.", "archivo_grande");
        }
        if (!$parte->isValid()) {
            throw new ManualRechazado("No se pudo recibir una parte del archivo.", "parte_invalida");
        }
        $tamano = (int) $parte->getSize();
        if ($tamano <= 0 || $tamano > self::PARTE || $desde < 0 || $desde + $tamano > $total) {
            throw new ManualRechazado("Parte del archivo fuera de lugar.", "parte_invalida");
        }

        $carpeta = $this->absoluta("subidas");
        $this->asegurarCarpeta($carpeta);
        $datos = "$carpeta/$subida.parte";
        $meta = "$carpeta/$subida.json";
        $usuario = (int) $autor->getId();
        if ($desde === 0) {
            $this->purgarSubidas($carpeta);
            file_put_contents($meta, json_encode(["usuario" => $usuario, "total" => $total, "nombre" => $nombre]));
            file_put_contents($datos, "");
        }
        $previo = is_file($meta) ? json_decode((string) file_get_contents($meta), true) : null;
        if (!is_array($previo) || ($previo["usuario"] ?? null) !== $usuario || ($previo["total"] ?? null) !== $total) {
            throw new ManualRechazado("La subida venció o no existe; vuelva a subir el archivo.", "subida_vencida", 409, ["recibidos" => 0]);
        }
        clearstatcache(true, $datos);
        $recibidos = is_file($datos) ? (int) filesize($datos) : 0;
        if ($recibidos !== $desde) {
            throw new ManualRechazado("Se perdió una parte de la subida.", "subida_desfasada", 409, ["recibidos" => $recibidos]);
        }

        $entrada = fopen($parte->getPathname(), "rb");
        $salida = fopen($datos, "ab");
        if ($entrada === false || $salida === false || stream_copy_to_stream($entrada, $salida) !== $tamano) {
            throw new ManualRechazado("No se pudo guardar el archivo.", "guardar_fallo", 500);
        }
        fclose($entrada);
        fclose($salida);

        $recibidos += $tamano;
        if ($recibidos < $total) {
            return ["recibidos" => $recibidos, "recurso" => null];
        }

        try {
            return ["recibidos" => $recibidos, "recurso" => $this->registrar($datos, (string) $previo["nombre"], $total, $autor)];
        } finally {
            @unlink($datos);
            @unlink($meta);
        }
    }

    /** @return array<string, mixed> */
    public function presentar(ManualRecurso $r, ?int $ahora = null): array
    {
        $exp = (intdiv($ahora ?? time(), self::VENTANA) + self::VIGENCIA_VENTANAS) * self::VENTANA;

        return [
            "id" => $r->getId(),
            "tipo" => $r->getTipo()->value,
            "nombre" => $r->getNombre(),
            "mime" => $r->getMime(),
            "tamano" => $r->getTamano(),
            "ancho" => $r->getAncho(),
            "alto" => $r->getAlto(),
            "creadoEn" => $r->getCreadoEn()->format(\DATE_ATOM),
            "url" => sprintf("/manual/recursos/%d/%s?exp=%d", $r->getId(), $this->firma((int) $r->getId(), $exp), $exp),
        ];
    }

    public function firmaValida(int $id, string $firma, int $exp, ?int $ahora = null): bool
    {
        return $exp >= ($ahora ?? time()) && hash_equals($this->firma($id, $exp), $firma);
    }

    public function absoluta(string $ruta): string
    {
        return rtrim($this->directorio, "/") . "/" . $ruta;
    }

    /** Quita el registro y su contenido del disco. Sin flush. */
    public function borrar(ManualRecurso $recurso): void
    {
        $this->em->remove($recurso);
        @unlink($this->absoluta($recurso->getRuta()));
    }

    private function registrar(string $origen, string $nombre, int $tamano, Usuario $autor): ManualRecurso
    {
        $nombre = Archivos::nombreSeguro($nombre);
        [$tipo, $mime, $extension, $ancho, $alto] = TipoArchivo::reconocer($origen, strtolower(pathinfo($nombre, PATHINFO_EXTENSION)))
            ?? throw new ManualRechazado("Tipo de archivo no permitido: se aceptan imágenes (JPG, PNG, GIF, WebP), videos (MP4, MOV, WebM) y documentos (PDF, Word, Excel, PowerPoint, texto).", "tipo_no_permitido");
        $maximo = TipoArchivo::maximo($tipo);
        if ($tamano > $maximo) {
            $nombreTipo = match ($tipo) {
                TipoRecursoManual::Imagen => "Una imagen",
                TipoRecursoManual::Video => "Un video",
                TipoRecursoManual::Documento => "Un documento",
            };
            throw new ManualRechazado(sprintf("%s no puede pasar de %d MB.", $nombreTipo, intdiv($maximo, 1024 * 1024)), "archivo_grande");
        }

        $ruta = sprintf("%s/%s.%s", date("Y/m"), bin2hex(random_bytes(16)), $extension);
        $destino = $this->absoluta($ruta);
        $this->asegurarCarpeta(dirname($destino));
        if (!rename($origen, $destino)) {
            throw new ManualRechazado("No se pudo guardar el archivo.", "guardar_fallo", 500);
        }

        $recurso = new ManualRecurso($tipo, $nombre, $mime, $tamano, $ruta, $autor, $ancho, $alto);
        $this->em->persist($recurso);
        $this->em->flush();

        return $recurso;
    }

    private function asegurarCarpeta(string $carpeta): void
    {
        if (!is_dir($carpeta) && !mkdir($carpeta, 0750, true) && !is_dir($carpeta)) {
            throw new ManualRechazado("No se pudo guardar el archivo.", "guardar_fallo", 500);
        }
    }

    private function purgarSubidas(string $carpeta): void
    {
        $limite = time() - self::SUBIDA_VENCE;
        foreach ([...glob("$carpeta/*.parte") ?: [], ...glob("$carpeta/*.json") ?: []] as $archivo) {
            if ((int) @filemtime($archivo) < $limite) {
                @unlink($archivo);
            }
        }
    }

    private function firma(int $id, int $exp): string
    {
        return substr(hash_hmac("sha256", "manual-recurso:$id:$exp", $this->secreto), 0, 32);
    }
}
