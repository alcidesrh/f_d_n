<?php

declare(strict_types=1);

namespace App\Entity;

use App\Entity\Enum\TipoRecursoManual;
use Doctrine\ORM\Mapping as ORM;

/**
 * Archivo de la biblioteca del manual (ADR-083): una imagen, un video o un
 * documento que los tutoriales muestran por id. El contenido vive en disco
 * (`App\Manual\Recursos`, `MANUAL_ARCHIVOS_DIR`); aquí solo los metadatos.
 * Uno mismo puede estar en varios tutoriales; no se borra mientras alguno
 * lo use.
 */
#[ORM\Entity]
class ManualRecurso
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\Column(length: 10, enumType: TipoRecursoManual::class)]
    private TipoRecursoManual $tipo;

    #[ORM\Column(length: 160)]
    private string $nombre;

    #[ORM\Column(length: 100)]
    private string $mime;

    /** Bytes. */
    #[ORM\Column(type: "bigint")]
    private string|int $tamano;

    #[ORM\Column(nullable: true)]
    private ?int $ancho = null;

    #[ORM\Column(nullable: true)]
    private ?int $alto = null;

    /** Relativa al directorio de archivos del manual. */
    #[ORM\Column(length: 120)]
    private string $ruta;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: "SET NULL")]
    private ?Usuario $subidoPor;

    #[ORM\Column]
    private \DateTimeImmutable $creadoEn;

    public function __construct(TipoRecursoManual $tipo, string $nombre, string $mime, int $tamano, string $ruta, ?Usuario $subidoPor, ?int $ancho = null, ?int $alto = null)
    {
        $this->tipo = $tipo;
        $this->nombre = $nombre;
        $this->mime = $mime;
        $this->tamano = $tamano;
        $this->ruta = $ruta;
        $this->subidoPor = $subidoPor;
        $this->ancho = $ancho;
        $this->alto = $alto;
        $this->creadoEn = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getTipo(): TipoRecursoManual
    {
        return $this->tipo;
    }

    public function getNombre(): string
    {
        return $this->nombre;
    }

    public function renombrar(string $nombre): static
    {
        $this->nombre = $nombre;

        return $this;
    }

    public function getMime(): string
    {
        return $this->mime;
    }

    public function getTamano(): int
    {
        return (int) $this->tamano;
    }

    public function getAncho(): ?int
    {
        return $this->ancho;
    }

    public function getAlto(): ?int
    {
        return $this->alto;
    }

    public function getRuta(): string
    {
        return $this->ruta;
    }

    public function getSubidoPor(): ?Usuario
    {
        return $this->subidoPor;
    }

    public function getCreadoEn(): \DateTimeImmutable
    {
        return $this->creadoEn;
    }
}
