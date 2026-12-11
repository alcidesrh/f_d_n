<?php

declare(strict_types=1);

namespace App\Entity;

use App\Entity\Enum\TipoEntradaManual;
use Doctrine\DBAL\Types\Types;
use Doctrine\ORM\Mapping as ORM;

/**
 * Entrada del índice del manual de uso (ADR-083): un tema (agrupa otras
 * entradas) o un tutorial (la hoja, con su contenido en `bloques`). El
 * árbol se arma con `padre` y `posicion`; al borrar una entrada se van sus
 * descendientes (`ON DELETE CASCADE`). `visible` en falso la deja en
 * borrador: solo la ve quien edita el manual, y con ella todo lo que cuelga.
 * Solo se usa por `App\Manual` y `/api/manual`; no se publica en GraphQL.
 */
#[ORM\Entity]
#[ORM\Index(columns: ["padre_id", "posicion"], name: "idx_manual_entrada_padre")]
class ManualEntrada
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: "CASCADE")]
    private ?ManualEntrada $padre = null;

    #[ORM\Column(length: 10, enumType: TipoEntradaManual::class)]
    private TipoEntradaManual $tipo;

    #[ORM\Column(length: 120)]
    private string $titulo;

    /** Nombre de Material Symbols (`point-of-sale`); sin él, el del tipo. */
    #[ORM\Column(length: 80, nullable: true)]
    private ?string $icono = null;

    /** Qué se aprende, en una o dos líneas: se ve en el índice del tema. */
    #[ORM\Column(length: 300, nullable: true)]
    private ?string $resumen = null;

    #[ORM\Column]
    private bool $visible = true;

    #[ORM\Column]
    private int $posicion = 0;

    /**
     * Contenido de un tutorial, en orden (`App\Manual\Bloques`): `texto`,
     * `titulo`, `aviso`, `imagen`, `video`, `documento`. Los de archivo
     * apuntan a un `ManualRecurso` por id. Un tema no tiene.
     *
     * @var list<array<string, mixed>>
     */
    #[ORM\Column(type: Types::JSON, options: ["default" => "[]"])]
    private array $bloques = [];

    #[ORM\Column]
    private \DateTimeImmutable $actualizadoEn;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: "SET NULL")]
    private ?Usuario $actualizadoPor = null;

    public function __construct(TipoEntradaManual $tipo, string $titulo, ?ManualEntrada $padre, int $posicion)
    {
        $this->tipo = $tipo;
        $this->titulo = $titulo;
        $this->padre = $padre;
        $this->posicion = $posicion;
        $this->actualizadoEn = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getPadre(): ?ManualEntrada
    {
        return $this->padre;
    }

    public function colocar(?ManualEntrada $padre, int $posicion): static
    {
        $this->padre = $padre;
        $this->posicion = $posicion;

        return $this;
    }

    public function getTipo(): TipoEntradaManual
    {
        return $this->tipo;
    }

    public function esTutorial(): bool
    {
        return $this->tipo === TipoEntradaManual::Tutorial;
    }

    public function getTitulo(): string
    {
        return $this->titulo;
    }

    public function getIcono(): ?string
    {
        return $this->icono;
    }

    public function getResumen(): ?string
    {
        return $this->resumen;
    }

    public function describir(string $titulo, ?string $icono, ?string $resumen, bool $visible): static
    {
        $this->titulo = $titulo;
        $this->icono = $icono;
        $this->resumen = $resumen;
        $this->visible = $visible;

        return $this;
    }

    public function isVisible(): bool
    {
        return $this->visible;
    }

    public function setVisible(bool $visible): static
    {
        $this->visible = $visible;

        return $this;
    }

    public function getPosicion(): int
    {
        return $this->posicion;
    }

    /** @return list<array<string, mixed>> */
    public function getBloques(): array
    {
        return $this->bloques;
    }

    /** @param list<array<string, mixed>> $bloques ya validados (`Bloques::normalizar`) */
    public function setBloques(array $bloques): static
    {
        $this->bloques = $bloques;

        return $this;
    }

    public function getActualizadoEn(): \DateTimeImmutable
    {
        return $this->actualizadoEn;
    }

    public function getActualizadoPor(): ?Usuario
    {
        return $this->actualizadoPor;
    }

    public function tocar(?Usuario $usuario): static
    {
        $this->actualizadoEn = new \DateTimeImmutable();
        $this->actualizadoPor = $usuario;

        return $this;
    }
}
