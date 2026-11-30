<?php

declare(strict_types=1);

namespace App\Entity;

use App\Entity\Enum\EstadoFacturacion;
use Doctrine\ORM\Mapping as ORM;
use Symfony\Component\Uid\Uuid;

/**
 * Enlace de cobro (ADR-077): lo genera alguien con `pago.enlace` para que
 * quien lo abra pague una vez, con tarjeta, a la empresa elegida, sin
 * boletos ni cliente. Si se factura, lleva el titular (no se guarda como
 * `Cliente`). Cada intento de pagarlo es un `PagoEnlace`; `pago` es el
 * aprobado. Sin GraphQL.
 */
#[ORM\Entity]
#[ORM\UniqueConstraint(name: "uq_enlace_cobro_token", columns: ["token"])]
#[ORM\Index(columns: ["empresa_id", "creado"], name: "idx_enlace_cobro_empresa")]
class EnlaceCobro
{
    public const ESTADO_VIGENTE = "vigente";
    public const ESTADO_PAGADO = "pagado";
    public const ESTADO_VENCIDO = "vencido";
    public const ESTADO_ANULADO = "anulado";

    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** Lo único que identifica el enlace en su URL: al azar (v4), no se adivina. */
    #[ORM\Column(type: "uuid")]
    private Uuid $token;

    /** Empresa que cobra (su comercio en la pasarela) y que factura. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(nullable: false)]
    private Empresa $empresa;

    #[ORM\Column]
    private \DateTimeImmutable $expira;

    /** El margen tal como se eligió («2 horas»), para mostrarlo. */
    #[ORM\Column(length: 40)]
    private string $vigencia;

    #[ORM\Column]
    private bool $facturar;

    #[ORM\Column(length: 20, nullable: true)]
    private ?string $receptorNit;

    #[ORM\Column(length: 255, nullable: true)]
    private ?string $receptorNombre;

    #[ORM\Column(length: 180, nullable: true)]
    private ?string $receptorCorreo;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?Usuario $creadoPor;

    #[ORM\Column]
    private \DateTimeImmutable $creado;

    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $anulado = null;

    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?Usuario $anuladoPor = null;

    /** El intento aprobado: con él el enlace queda pagado. */
    #[ORM\OneToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?PagoEnlace $pago = null;

    #[ORM\OneToOne(cascade: ["persist"])]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?Factura $factura = null;

    #[ORM\Column(length: 20, enumType: EstadoFacturacion::class)]
    private EstadoFacturacion $estadoFacturacion = EstadoFacturacion::NO_APLICA;

    #[ORM\Column(length: 500, nullable: true)]
    private ?string $errorFacturacion = null;

    /**
     * @param array{nit: string, nombre: string, correo: ?string}|null $receptor el titular de la factura; null = sin factura
     */
    public function __construct(Empresa $empresa, \DateTimeImmutable $creado, \DateTimeImmutable $expira, string $vigencia, ?Usuario $creadoPor, ?array $receptor)
    {
        $this->token = Uuid::v4();
        $this->empresa = $empresa;
        $this->creado = $creado;
        $this->expira = $expira;
        $this->vigencia = $vigencia;
        $this->creadoPor = $creadoPor;
        $this->facturar = $receptor !== null;
        $this->receptorNit = $receptor["nit"] ?? null;
        $this->receptorNombre = $receptor["nombre"] ?? null;
        $this->receptorCorreo = $receptor["correo"] ?? null;
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getToken(): Uuid
    {
        return $this->token;
    }

    public function getEmpresa(): Empresa
    {
        return $this->empresa;
    }

    public function getExpira(): \DateTimeImmutable
    {
        return $this->expira;
    }

    public function getVigencia(): string
    {
        return $this->vigencia;
    }

    public function isFacturar(): bool
    {
        return $this->facturar;
    }

    public function getReceptorNit(): ?string
    {
        return $this->receptorNit;
    }

    public function getReceptorNombre(): ?string
    {
        return $this->receptorNombre;
    }

    public function getReceptorCorreo(): ?string
    {
        return $this->receptorCorreo;
    }

    public function getCreadoPor(): ?Usuario
    {
        return $this->creadoPor;
    }

    public function getCreado(): \DateTimeImmutable
    {
        return $this->creado;
    }

    public function getAnulado(): ?\DateTimeImmutable
    {
        return $this->anulado;
    }

    public function getAnuladoPor(): ?Usuario
    {
        return $this->anuladoPor;
    }

    public function getPago(): ?PagoEnlace
    {
        return $this->pago;
    }

    /** `vigente`, `pagado`, `vencido` o `anulado`. */
    public function estado(\DateTimeImmutable $ahora): string
    {
        return match (true) {
            $this->pago !== null => self::ESTADO_PAGADO,
            $this->anulado !== null => self::ESTADO_ANULADO,
            $ahora >= $this->expira => self::ESTADO_VENCIDO,
            default => self::ESTADO_VIGENTE,
        };
    }

    public function vigente(\DateTimeImmutable $ahora): bool
    {
        return $this->estado($ahora) === self::ESTADO_VIGENTE;
    }

    public function anular(?Usuario $usuario, \DateTimeImmutable $ahora): void
    {
        $this->anulado = $ahora;
        $this->anuladoPor = $usuario;
    }

    /** Queda pagado con `$pago`; si se factura, la factura queda pendiente hasta certificarla. */
    public function pagar(PagoEnlace $pago): void
    {
        $this->pago = $pago;
        if ($this->facturar) {
            $this->estadoFacturacion = EstadoFacturacion::PENDIENTE;
        }
    }

    public function getFactura(): ?Factura
    {
        return $this->factura;
    }

    public function certificar(Factura $factura): void
    {
        $this->factura = $factura;
        $this->estadoFacturacion = EstadoFacturacion::CERTIFICADA;
        $this->errorFacturacion = null;
    }

    public function getEstadoFacturacion(): EstadoFacturacion
    {
        return $this->estadoFacturacion;
    }

    public function getErrorFacturacion(): ?string
    {
        return $this->errorFacturacion;
    }

    public function setErrorFacturacion(?string $error): void
    {
        $this->errorFacturacion = $error !== null ? mb_substr($error, 0, 500) : null;
    }
}
