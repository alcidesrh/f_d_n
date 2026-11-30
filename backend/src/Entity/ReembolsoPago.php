<?php

declare(strict_types=1);

namespace App\Entity;

use App\Entity\Embeddable\Precio;
use App\Entity\Enum\EstadoReembolso;
use App\Entity\Enum\TipoDevolucion;
use Doctrine\ORM\Mapping as ORM;
use Money\Money;

/**
 * Un intento de devolver un cobro con tarjeta (ADR-075): lo pide alguien
 * con `pago.reembolsar` desde «Transacciones con tarjeta», o lo hace el
 * sistema solo cuando una compra o una modificación cobrada no se pudo
 * registrar (sin usuario). Con estas filas se calcula cuánto queda por
 * devolver de cada compra.
 *
 * Se escribe `enviado` antes de llamar a la pasarela y se cierra con su
 * respuesta. Si la pasarela no respondió (`incierto`), se resuelve después
 * (`DevolucionIncierta`). Sin GraphQL.
 */
#[ORM\Entity]
#[ORM\Index(columns: ["transaccion"], name: "idx_reembolso_pago_transaccion")]
#[ORM\Index(columns: ["pago_web_id"], name: "idx_reembolso_pago_pago_web")]
class ReembolsoPago
{
    #[ORM\Id]
    #[ORM\GeneratedValue]
    #[ORM\Column]
    private ?int $id = null;

    /** Empresa del comercio que cobró. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?Empresa $empresa;

    /** Id del cobro original en la pasarela (`referenciaPasarela` de la compra). */
    #[ORM\Column(length: 100)]
    private string $transaccion;

    /** La compra del cobro, o la compra de la modificación. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?PagoWeb $pagoWeb;

    /** Si el cobro es el de una modificación hecha por el cliente (ADR-059). */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?ModificacionCompra $modificacion;

    #[ORM\Column(length: 12, enumType: TipoDevolucion::class)]
    private TipoDevolucion $tipo;

    #[ORM\Column(length: 12, enumType: EstadoReembolso::class)]
    private EstadoReembolso $estado = EstadoReembolso::ENVIADO;

    #[ORM\Embedded(class: Precio::class)]
    private Precio $monto;

    #[ORM\Column(length: 500)]
    private string $motivo;

    /** Id de la anulación o del reembolso en la pasarela. */
    #[ORM\Column(length: 100, nullable: true)]
    private ?string $referencia = null;

    /** Lo que respondió la pasarela si no la aceptó, o por qué quedó incierto. */
    #[ORM\Column(length: 500, nullable: true)]
    private ?string $mensaje = null;

    /** Quién lo pidió; null = el sistema (cobro sin venta). */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?Usuario $usuario;

    /** Cuándo se resolvió una devolución sin respuesta. */
    #[ORM\Column(nullable: true)]
    private ?\DateTimeImmutable $resuelto = null;

    /** Quién la marcó como «no salió»; null si la confirmó la pasarela. */
    #[ORM\ManyToOne]
    #[ORM\JoinColumn(onDelete: "SET NULL")]
    private ?Usuario $resueltoPor = null;

    /** El motivo de quien la marcó como «no salió», o lo que mostró la pasarela. */
    #[ORM\Column(length: 500, nullable: true)]
    private ?string $resolucion = null;

    #[ORM\Column]
    private \DateTimeImmutable $creado;

    #[ORM\Column]
    private \DateTimeImmutable $actualizado;

    public function __construct(
        ?Empresa $empresa,
        string $transaccion,
        ?PagoWeb $pagoWeb,
        ?ModificacionCompra $modificacion,
        TipoDevolucion $tipo,
        Money $monto,
        string $motivo,
        ?Usuario $usuario,
    ) {
        $this->empresa = $empresa;
        $this->transaccion = $transaccion;
        $this->pagoWeb = $pagoWeb;
        $this->modificacion = $modificacion;
        $this->tipo = $tipo;
        $this->monto = Precio::fromMoney($monto);
        $this->motivo = mb_substr($motivo, 0, 500);
        $this->usuario = $usuario;
        $this->creado = $this->actualizado = new \DateTimeImmutable();
    }

    /** La respuesta de la pasarela (o su falta). */
    public function cerrar(EstadoReembolso $estado, TipoDevolucion $tipo, ?string $referencia = null, ?string $mensaje = null): void
    {
        if ($this->estado !== EstadoReembolso::ENVIADO) {
            throw new \LogicException(sprintf("La devolución %s ya tiene respuesta (%s).", $this->id ?? "nueva", $this->estado->value));
        }
        $this->estado = $estado;
        $this->tipo = $tipo;
        $this->referencia = $referencia !== null ? mb_substr($referencia, 0, 100) : null;
        $this->mensaje = $mensaje !== null ? mb_substr($mensaje, 0, 500) : null;
        $this->actualizado = new \DateTimeImmutable();
    }

    /**
     * Resuelve una devolución sin respuesta: aprobada, con el tipo y el id de
     * la relacionada que la muestra, o rechazada («no salió», por `$por`). El
     * mensaje de por qué quedó incierta se conserva.
     */
    public function resolver(EstadoReembolso $estado, string $resolucion, ?Usuario $por = null, ?TipoDevolucion $tipo = null, ?string $referencia = null): void
    {
        if ($this->estado !== EstadoReembolso::INCIERTO || !in_array($estado, [EstadoReembolso::APROBADO, EstadoReembolso::RECHAZADO], true)) {
            throw new \LogicException(sprintf("La devolución %s está %s: no se resuelve como %s.", $this->id ?? "nueva", $this->estado->value, $estado->value));
        }
        $this->estado = $estado;
        $this->tipo = $tipo ?? $this->tipo;
        $this->referencia = $referencia !== null ? mb_substr($referencia, 0, 100) : $this->referencia;
        $this->resolucion = mb_substr($resolucion, 0, 500);
        $this->resueltoPor = $por;
        $this->resuelto = $this->actualizado = new \DateTimeImmutable();
    }

    public function getId(): ?int
    {
        return $this->id;
    }

    public function getEmpresa(): ?Empresa
    {
        return $this->empresa;
    }

    public function getTransaccion(): string
    {
        return $this->transaccion;
    }

    public function getPagoWeb(): ?PagoWeb
    {
        return $this->pagoWeb;
    }

    public function getModificacion(): ?ModificacionCompra
    {
        return $this->modificacion;
    }

    public function getTipo(): TipoDevolucion
    {
        return $this->tipo;
    }

    public function getEstado(): EstadoReembolso
    {
        return $this->estado;
    }

    public function getMonto(): Money
    {
        return $this->monto->toMoney();
    }

    public function getMotivo(): string
    {
        return $this->motivo;
    }

    public function getReferencia(): ?string
    {
        return $this->referencia;
    }

    public function getMensaje(): ?string
    {
        return $this->mensaje;
    }

    public function getUsuario(): ?Usuario
    {
        return $this->usuario;
    }

    public function getResuelto(): ?\DateTimeImmutable
    {
        return $this->resuelto;
    }

    public function getResueltoPor(): ?Usuario
    {
        return $this->resueltoPor;
    }

    public function getResolucion(): ?string
    {
        return $this->resolucion;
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
