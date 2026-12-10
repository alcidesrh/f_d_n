<?php

namespace App\Entity;

use App\Acceso\Recurso;
use App\Attribute\ApiResourceNoPagination;
use App\Attribute\Color;
use App\Entity\Base\Base;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity]
#[ApiResourceNoPagination]
#[Recurso(nombre: "Empresas", area: "Empresas", lecturaLibre: true, empresa: "@id")]
class Empresa extends Base
{
    /** Colores por defecto, por id: la empresa que no eligió uno toma el de `id % 10`. */
    public const PALETA = ["blue", "teal", "red", "amber", "purple", "cyan", "pink", "green", "orange", "indigo"];

    #[ORM\Column(length: 255)]
    private ?string $nombre = null;

    /** Nombre corto para listas y pantallas. */
    #[ORM\Column(length: 15, nullable: true)]
    private ?string $alias = null;

    /**
     * Rampa de la paleta del frontend (`blue`, `orange`…, las de
     * `Color::RAMPAS`) que distingue a la empresa en el calendario de
     * salidas y en el seguimiento; sigue sola al modo claro u oscuro. Sin
     * elegir (las que trae la sincronización), la de su id en `PALETA`.
     */
    #[Color]
    #[ORM\Column(length: 10, nullable: true)]
    #[Assert\Choice(choices: Color::RAMPAS, message: "Elija un color de la paleta.")]
    private ?string $color = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $nombreComercial = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $denominacionSocial = null;

    #[ORM\Column(length: 20, nullable: true)]
    private ?string $nit = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $direccion = null;

    #[ORM\Column(length: 20, nullable: true)]
    private ?string $telefono = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $email = null;

    /** Afiliación al IVA ante la SAT (`GEN`, `PEQ`, …): va en cada factura. */
    #[ORM\Column(length: 5, options: ["default" => "GEN"])]
    private string $afiliacionIva = "GEN";

    /**
     * Frases de la SAT que lleva cada factura, `tipo-escenario` separadas por
     * coma (p. ej. `1-1,2-1`: sujeto a pagos trimestrales ISR y agente de
     * retención del IVA). Deben coincidir con las registradas en la SAT.
     */
    #[ORM\Column(length: 100, options: ["default" => "1-1"])]
    private string $frasesFel = "1-1";

    /**
     * Solo las activas aparecen en filtros y selectores (`CollectionResolver`).
     * Una desactivada sigue visible en su pantalla, para activarla de nuevo.
     */
    #[ORM\Column(nullable: true, options: ["default" => true])]
    private ?bool $activa = true;

    #[ORM\OneToMany(targetEntity: Bus::class, mappedBy: "empresa")]
    private Collection $buses;

    public function __construct()
    {
        $this->buses = new ArrayCollection();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getNombre(): ?string
    {
        return $this->nombre;
    }

    public function setNombre(string $nombre): static
    {
        $this->nombre = $nombre;

        return $this;
    }

    public function getAlias(): ?string
    {
        return $this->alias;
    }

    public function setAlias(?string $alias): static
    {
        $this->alias = $alias;

        return $this;
    }

    /** Nombre para mostrar en todo (pantallas, tickets, PDF, chat): el alias, o el nombre si no tiene. Solo la factura (Forcon) usa `getNombre()`. */
    public function getNombreCorto(): ?string
    {
        return $this->alias ?: $this->nombre;
    }

    public function getLabel(): string
    {
        return $this->getNombreCorto() ?? (string) $this->getId();
    }

    /** El color elegido o, sin él, el de su id en la paleta por defecto. */
    public function getColor(): string
    {
        return $this->color ?? self::colorPorDefecto((int) $this->id);
    }

    /** El de la empresa `id` que no eligió color (también para quien lee la tabla sin la entidad). */
    public static function colorPorDefecto(int $id): string
    {
        return self::PALETA[abs($id) % \count(self::PALETA)];
    }

    public function setColor(?string $color): static
    {
        $this->color = $color ?: null;

        return $this;
    }

    public function getNombreComercial(): ?string
    {
        return $this->nombreComercial;
    }

    public function setNombreComercial(?string $nombreComercial): static
    {
        $this->nombreComercial = $nombreComercial;

        return $this;
    }

    public function getDenominacionSocial(): ?string
    {
        return $this->denominacionSocial;
    }

    public function setDenominacionSocial(?string $denominacionSocial): static
    {
        $this->denominacionSocial = $denominacionSocial;

        return $this;
    }

    public function getNit(): ?string
    {
        return $this->nit;
    }

    public function setNit(?string $nit): static
    {
        $this->nit = $nit;

        return $this;
    }

    public function getDireccion(): ?string
    {
        return $this->direccion;
    }

    public function setDireccion(?string $direccion): static
    {
        $this->direccion = $direccion;

        return $this;
    }

    public function getTelefono(): ?string
    {
        return $this->telefono;
    }

    public function setTelefono(?string $telefono): static
    {
        $this->telefono = $telefono;

        return $this;
    }

    public function getEmail(): ?string
    {
        return $this->email;
    }

    public function setEmail(?string $email): static
    {
        $this->email = $email;

        return $this;
    }

    public function getAfiliacionIva(): string
    {
        return $this->afiliacionIva;
    }

    public function setAfiliacionIva(string $afiliacionIva): static
    {
        $this->afiliacionIva = strtoupper(trim($afiliacionIva));

        return $this;
    }

    public function getFrasesFel(): string
    {
        return $this->frasesFel;
    }

    public function setFrasesFel(string $frasesFel): static
    {
        $this->frasesFel = $frasesFel;

        return $this;
    }

    public function isActiva(): ?bool
    {
        return $this->activa;
    }

    public function setActiva(?bool $activa): static
    {
        $this->activa = $activa;

        return $this;
    }

    /**
     * Frases como pares `[tipo, escenario]`.
     *
     * @return list<array{0: int, 1: int}>
     */
    public function frases(): array
    {
        $frases = [];
        foreach (explode(",", $this->frasesFel) as $par) {
            if (preg_match('/^\s*(\d+)\s*-\s*(\d+)\s*$/', $par, $m)) {
                $frases[] = [(int) $m[1], (int) $m[2]];
            }
        }

        return $frases;
    }

    public function getBuses(): Collection
    {
        return $this->buses;
    }
}
