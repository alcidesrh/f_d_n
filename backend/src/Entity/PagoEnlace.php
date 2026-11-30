<?php

declare(strict_types=1);

namespace App\Entity;

use App\Entity\Embeddable\Precio;
use App\Entity\Enum\EstadoPagoEnlace;
use Doctrine\ORM\Mapping as ORM;
use Money\Money;

/**
 * Intento de pagar un enlace de cobro (ADR-077), como `PagoWeb` en una
 * compra: guarda lo necesario para seguir el cobro entre los pasos de 3-D
 * Secure y deja rastro de cada intento. Nunca guarda datos de la tarjeta,
 * salvo marca y últimos cuatro dígitos. Sin GraphQL.
 */
#[ORM\Entity]
#[ORM\Index(columns: ["enlace_id"], name: "idx_pago_enlace_enlace")]
#[ORM\UniqueConstraint(name: "uq_pago_enlace_referencia", columns: ["referencia_pasarela"])]
class PagoEnlace
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false, onDelete: "CASCADE")]
    private EnlaceCobro $enlace;

    #[ORM\Column(length: 20, enumType: EstadoPagoEnlace::class)]
    private EstadoPagoEnlace $estado = EstadoPagoEnlace::AUTENTICACION;

    #[ORM\Embedded(class: Precio::class)]
    private Precio $monto;

    /** Lo que escribió quien paga: va en la descripción del cobro y en la factura. */
    #[ORM\Column(length: 120)]
    private string $concepto;

    #[ORM\Column(length: 100)]
    private string $nombre;

    #[ORM\Column(length: 100, nullable: true)]
    private ?string $apellido;

    #[ORM\Column(length: 180)]
    private string $correo;

    #[ORM\Column(length: 30, nullable: true)]
    private ?string $telefono;

    #[ORM\Column(length: 12)]
    private string $marca;

    #[ORM\Column(length: 4)]
    private string $ultimos4;

    #[ORM\Column(length: 100, nullable: true)]
    private ?string $referenciaPasarela = null;

    #[ORM\Column(length: 50, nullable: true)]
    private ?string $autorizacion = null;

    #[ORM\Column(length: 500, nullable: true)]
    private ?string $mensaje = null;

    /**
     * Lo que la pasarela necesita para el siguiente paso del cobro (3-D
     * Secure); nunca datos de la tarjeta.
     *
     * @var array<string, string>|null
     */
    #[ORM\Column(type: "json", nullable: true)]
    private ?array $estadoPasarela = null;

    #[ORM\Column]
    private \DateTimeImmutable $creado;

    #[ORM\Column]
    private \DateTimeImmutable $actualizado;

    public function __construct(
        EnlaceCobro $enlace,
        Money $monto,
        string $concepto,
        string $nombre,
        ?string $apellido,
        string $correo,
        ?string $telefono,
        string $marca,
        string $ultimos4,
    ) {
        $this->enlace = $enlace;
        $this->monto = Precio::fromMoney($monto);
        $this->concepto = $concepto;
        $this->nombre = $nombre;
        $this->apellido = $apellido;
        $this->correo = $correo;
        $this->telefono = $telefono;
        $this->marca = $marca;
        $this->ultimos4 = $ultimos4;
        $this->creado = $this->actualizado = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getEnlace(): EnlaceCobro
    {
        return $this->enlace;
    }

    public function getEstado(): EstadoPagoEnlace
    {
        return $this->estado;
    }

    public function registrar(EstadoPagoEnlace $estado, ?string $referenciaPasarela = null, ?string $autorizacion = null, ?string $mensaje = null): void
    {
        if ($estado !== EstadoPagoEnlace::AUTENTICACION) {
            $this->estadoPasarela = null;
        }
        $this->estado = $estado;
        $this->referenciaPasarela = $referenciaPasarela ?? $this->referenciaPasarela;
        $this->autorizacion = $autorizacion ?? $this->autorizacion;
        $this->mensaje = $mensaje !== null ? mb_substr($mensaje, 0, 500) : $this->mensaje;
        $this->actualizado = new \DateTimeImmutable();
    }

    /**
     * Espera un paso del navegador (datos del dispositivo o desafío 3-D Secure).
     *
     * @param array<string, string> $estadoPasarela
     */
    public function esperarNavegador(?string $referenciaPasarela, array $estadoPasarela): void
    {
        $this->registrar(EstadoPagoEnlace::AUTENTICACION, $referenciaPasarela !== "" ? $referenciaPasarela : null);
        $this->estadoPasarela = $estadoPasarela;
    }

    /** @return array<string, string> */
    public function getEstadoPasarela(): array
    {
        return $this->estadoPasarela ?? [];
    }

    public function getMonto(): Money
    {
        return $this->monto->toMoney();
    }

    public function getConcepto(): string
    {
        return $this->concepto;
    }

    public function getNombre(): string
    {
        return $this->nombre;
    }

    public function getApellido(): ?string
    {
        return $this->apellido;
    }

    public function getNombreCompleto(): string
    {
        return trim($this->nombre . " " . ($this->apellido ?? ""));
    }

    public function getCorreo(): string
    {
        return $this->correo;
    }

    public function getTelefono(): ?string
    {
        return $this->telefono;
    }

    public function getMarca(): string
    {
        return $this->marca;
    }

    public function getUltimos4(): string
    {
        return $this->ultimos4;
    }

    public function getReferenciaPasarela(): ?string
    {
        return $this->referenciaPasarela;
    }

    public function getAutorizacion(): ?string
    {
        return $this->autorizacion;
    }

    public function getMensaje(): ?string
    {
        return $this->mensaje;
    }

    public function getCreado(): \DateTimeImmutable
    {
        return $this->creado;
    }

    public function getActualizado(): \DateTimeImmutable
    {
        return $this->actualizado;
    }
}
