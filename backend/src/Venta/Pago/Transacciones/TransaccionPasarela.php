<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Venta\Boleto\DatosBoleto;
use Money\Money;

/**
 * Una transacción de la pasarela tal como la cuenta (ADR-075): no se guarda
 * copia, se consulta en cada uso. De la tarjeta, solo marca y últimos 4.
 */
final readonly class TransaccionPasarela
{
    /**
     * @param list<array{codigo: string, nombre: string, exito: bool, motivo: ?string}> $aplicaciones
     * @param list<TransaccionPasarela>                                                         $relacionadas solo en el detalle
     */
    public function __construct(
        public string $id,
        public ?\DateTimeImmutable $fecha,
        /** La que mandamos al cobrar (`clientReferenceInformation.code`): el token del pago o de la modificación. */
        public ?string $referencia,
        public ?Money $monto,
        public EstadoTransaccion $estado,
        public array $aplicaciones = [],
        public ?string $marca = null,
        public ?string $ultimos4 = null,
        public ?string $autorizacion = null,
        /** ECI de 3-D Secure tal como llega (05/02 autenticada, 06/01 intento, 07/00 sin autenticar). */
        public ?string $eci = null,
        /** Decisión del análisis de riesgo (ACCEPT, REVIEW, REJECT) y su puntaje. */
        public ?string $riesgo = null,
        public ?string $puntaje = null,
        public array $relacionadas = [],
    ) {}

    /**
     * El cobro con sus relacionadas: si una anulación o reembolsos aprobados
     * lo devolvieron, su estado lo dice.
     *
     * @param list<TransaccionPasarela> $relacionadas
     */
    public function conRelacionadas(array $relacionadas): self
    {
        $estado = $this->estado;
        if ($estado->esCobro()) {
            $reembolsado = null;
            foreach ($relacionadas as $r) {
                if ($r->estado === EstadoTransaccion::ANULACION) {
                    $estado = EstadoTransaccion::ANULADA;
                    $reembolsado = null;
                    break;
                }
                if ($r->estado === EstadoTransaccion::REEMBOLSO && $r->monto !== null) {
                    $reembolsado = $reembolsado === null ? $r->monto : $reembolsado->add($r->monto);
                }
            }
            if ($reembolsado !== null && $reembolsado->isPositive() && $this->monto !== null && $reembolsado->getCurrency()->equals($this->monto->getCurrency())) {
                $estado = $reembolsado->greaterThanOrEqual($this->monto) ? EstadoTransaccion::REEMBOLSADA : EstadoTransaccion::REEMBOLSADA_PARCIAL;
            }
        }

        return new self(
            $this->id, $this->fecha, $this->referencia, $this->monto, $estado, $this->aplicaciones,
            $this->marca, $this->ultimos4, $this->autorizacion, $this->eci, $this->riesgo, $this->puntaje, $relacionadas,
        );
    }

    /** 3-D Secure según el ECI: `autenticada`, `intento`, `sin_autenticar` o null si no llegó. */
    public function autenticacion(): ?string
    {
        return match ($this->eci) {
            "05", "02" => "autenticada",
            "06", "01" => "intento",
            "07", "00" => "sin_autenticar",
            default => null,
        };
    }

    /** @return array<string, mixed> */
    public function toArray(): array
    {
        return [
            "id" => $this->id,
            "fecha" => $this->fecha?->format(\DATE_ATOM),
            "referencia" => $this->referencia,
            "monto" => DatosBoleto::importe($this->monto),
            "estado" => $this->estado->value,
            "aplicaciones" => $this->aplicaciones,
            "tarjeta" => ["marca" => $this->marca, "ultimos4" => $this->ultimos4],
            "autorizacion" => $this->autorizacion,
            "autenticacion" => $this->autenticacion(),
            "eci" => $this->eci,
            "riesgo" => $this->riesgo === null && $this->puntaje === null ? null : ["decision" => $this->riesgo, "puntaje" => $this->puntaje],
            "relacionadas" => array_map(static fn(self $r) => $r->toArray(), $this->relacionadas),
        ];
    }
}
