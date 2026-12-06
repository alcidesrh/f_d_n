<?php

namespace App\Entity;

use App\Acceso\Recurso;
use ApiPlatform\Metadata\ApiProperty;
use App\Attribute\ApiResourcePaginationPage;
use App\Entity\Base\Base;
use App\Entity\Base\Traits\TimestampableEntityTrait;
use App\Entity\Enum\EstadoSalida;
use Doctrine\Common\Collections\ArrayCollection;
use Doctrine\Common\Collections\Collection;
use Doctrine\ORM\Mapping as ORM;

#[ORM\Entity]
#[ORM\Index(columns: ["fecha", "empresa_id", "ruta_id"], name: "idx_salida_fecha_empresa_ruta")]
#[ORM\UniqueConstraint(name: "uniq_salida_legacy_id", columns: ["legacy_id"])]
#[ApiResourcePaginationPage]
#[Recurso(nombre: "Salidas", area: "Salidas", soloLectura: true, ver: "salida.ver", empresa: "empresa")]
class Salida extends Base
{
    use TimestampableEntityTrait;

    #[ORM\Column]
    private ?\DateTime $fecha = null;

    #[ORM\Column(type: "string", length: 50, nullable: true)]
    private ?string $legacyId = null;

    #[ORM\ManyToOne]
    private ?Empresa $empresa = null;

    #[ORM\ManyToOne]
    private ?Bus $bus = null;

    #[ORM\Column(type: "string", length: 20, enumType: EstadoSalida::class)]
    private EstadoSalida $estado = EstadoSalida::PROGRAMADA;

    /**
     * Venta pausada: la salida no se ofrece ni se vende en estaciones,
     * agencias ni la página web (tampoco se reasigna ni se agenda a ella),
     * hasta que se reanude. Lo ya vendido sigue igual (ADR-080).
     */
    #[ORM\Column(options: ["default" => false])]
    private bool $ventaPausada = false;

    /**
     * @var Collection<int, BoletoAsiento>
     */
    #[ORM\OneToMany(targetEntity: BoletoAsiento::class, mappedBy: "salida")]
    private Collection $boletoAsientos;

    /** Ruta que recorre (ADR-030). */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private ?Ruta $ruta = null;

    /**
     * Horario en cada parada; lo escribe `App\Ruta\Horarios`.
     *
     * @var Collection<int, SalidaParada>
     */
    #[ApiProperty(readable: false, writable: false)]
    #[ORM\OneToMany(targetEntity: SalidaParada::class, mappedBy: "salida", cascade: ["remove"])]
    #[ORM\OrderBy(["orden" => "ASC"])]
    private Collection $horario;

    /** Quien programó la salida; nulo en las migradas del legado (no lo guardaba). */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: true, onDelete: "SET NULL")]
    private ?Usuario $createdBy = null;

    public function __construct()
    {
        $this->boletoAsientos = new ArrayCollection();
        $this->horario = new ArrayCollection();
    }

    public function isVentaPausada(): bool
    {
        return $this->ventaPausada;
    }

    public function setVentaPausada(bool $pausada): static
    {
        $this->ventaPausada = $pausada;

        return $this;
    }

    public function getFecha(): ?\DateTime
    {
        return $this->fecha;
    }

    public function setFecha(\DateTime $fecha): static
    {
        $this->fecha = $fecha;

        return $this;
    }

    public function getEmpresa(): ?Empresa
    {
        return $this->empresa;
    }

    public function setEmpresa(?Empresa $empresa): static
    {
        $this->empresa = $empresa;

        return $this;
    }

    public function getBus(): ?Bus
    {
        return $this->bus;
    }

    public function setBus(?Bus $bus): static
    {
        $this->bus = $bus;

        return $this;
    }

    public function getEstado(): EstadoSalida
    {
        return $this->estado;
    }

    /**
     * Transiciona el salida al nuevo estado, validando la máquina de estados:
     * programada -> abordando -> iniciada -> finalizada (lineal),
     * y programada -> cancelada (solo desde programada).
     *
     * @throws \DomainException si la transición no está permitida
     */
    public function setEstado(EstadoSalida $estado): static
    {
        if (
            $estado !== $this->estado &&
            !$this->estado->puedeTransicionarA($estado)
        ) {
            throw new \DomainException(
                sprintf(
                    "Transición de Salida inválida: %s -> %s",
                    $this->estado->value,
                    $estado->value,
                ),
            );
        }

        $this->estado = $estado;

        return $this;
    }

    public function getLegacyId(): ?string
    {
        return $this->legacyId;
    }

    public function setLegacyId(?string $legacyId): static
    {
        $this->legacyId = $legacyId;
        return $this;
    }

    /**
     * @return Collection<int, BoletoAsiento>
     */
    public function getBoletoAsientos(): Collection
    {
        return $this->boletoAsientos;
    }

    public function addBoletoAsiento(BoletoAsiento $boletoAsiento): static
    {
        if (!$this->boletoAsientos->contains($boletoAsiento)) {
            $this->boletoAsientos->add($boletoAsiento);
            $boletoAsiento->setSalida($this);
        }

        return $this;
    }

    public function removeBoletoAsiento(BoletoAsiento $boletoAsiento): static
    {
        if ($this->boletoAsientos->removeElement($boletoAsiento)) {
            // set the owning side to null (unless already changed)
            if ($boletoAsiento->getSalida() === $this) {
                $boletoAsiento->setSalida(null);
            }
        }

        return $this;
    }

    public function getCreatedBy(): ?Usuario
    {
        return $this->createdBy;
    }

    public function setCreatedBy(?Usuario $createdBy): static
    {
        $this->createdBy = $createdBy;

        return $this;
    }

    public function getRuta(): ?Ruta
    {
        return $this->ruta;
    }

    public function setRuta(?Ruta $ruta): static
    {
        $this->ruta = $ruta;

        return $this;
    }

    /** @return Collection<int, SalidaParada> en orden */
    public function getHorario(): Collection
    {
        return $this->horario;
    }
}
