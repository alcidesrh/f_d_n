<?php

namespace App\Entity;

use App\Acceso\Recurso;
use App\Attribute\ApiResourcePaginationPage;
use App\Attribute\IconName;
use App\Entity\Base\Base;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Validator\Constraints as Assert;

#[ORM\Entity]
#[ORM\InheritanceType("SINGLE_TABLE")]
#[ORM\DiscriminatorColumn(name: "tipo", type: "string")]
#[ORM\DiscriminatorMap([
    "enclave" => "Enclave",
    "estacion" => "Estacion",
])]
#[ApiResourcePaginationPage]
#[Recurso(nombre: "Enclaves", area: "Geografía", lecturaLibre: true)]
class Enclave extends Base
{
    #[ORM\Column(length: 255)]
    private ?string $nombre = null;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $direccion = null;

    /** Sigla corta (GUA, SEP): se imprime en grande en las guías de encomienda (ADR-035). */
    #[ORM\Column(length: 10, nullable: true)]
    private ?string $alias = null;

    /** Departamento (Guatemala) o distrito/estado fuera del país: agrupa los enclaves en la página web. */
    #[ORM\Column(length: 60, nullable: true)]
    private ?string $departamento = null;

    /** Ícono de Material Symbols (`#[IconName]`): la página web lo dibuja bajo la carretera del recorrido de las salidas; sin él, uno por defecto. */
    #[IconName]
    #[Assert\Length(max: 100)]
    #[Assert\Regex(pattern: IconName::PATRON, message: "El ícono debe ser un nombre de Material Symbols, como «garage-door-open».")]
    #[ORM\Column(length: 100, nullable: true)]
    private ?string $icon = null;

    #[ORM\Column(type: "decimal", precision: 10, scale: 7, nullable: true)]
    private ?string $latitud = null;

    #[ORM\Column(type: "decimal", precision: 10, scale: 7, nullable: true)]
    private ?string $longitud = null;

    /** Inactivo: deja de ofrecerse en las listas de estaciones (venta, boletos, encomiendas, reportes y página web); lo ya vendido se conserva. */
    #[ORM\Column(options: ["default" => true])]
    private bool $activo = true;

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

    public function getDireccion(): ?string
    {
        return $this->direccion;
    }

    public function setDireccion(?string $direccion): static
    {
        $this->direccion = $direccion;

        return $this;
    }

    public function getAlias(): ?string
    {
        return $this->alias;
    }

    public function setAlias(?string $alias): static
    {
        $this->alias =
            $alias !== null && trim($alias) !== ""
                ? mb_strtoupper(trim($alias))
                : null;

        return $this;
    }

    public function getDepartamento(): ?string
    {
        return $this->departamento;
    }

    public function setDepartamento(?string $departamento): static
    {
        $this->departamento = $departamento;

        return $this;
    }

    public function getIcon(): ?string
    {
        return $this->icon;
    }

    public function setIcon(?string $icon): static
    {
        $this->icon = $icon !== null && trim($icon) !== "" ? trim($icon) : null;

        return $this;
    }

    public function getLatitud(): ?string
    {
        return $this->latitud;
    }

    public function setLatitud(?string $latitud): static
    {
        $this->latitud = $latitud;

        return $this;
    }

    public function getLongitud(): ?string
    {
        return $this->longitud;
    }

    public function setLongitud(?string $longitud): static
    {
        $this->longitud = $longitud;

        return $this;
    }

    public function isActivo(): bool
    {
        return $this->activo;
    }

    public function setActivo(bool $activo): static
    {
        $this->activo = $activo;

        return $this;
    }
}
