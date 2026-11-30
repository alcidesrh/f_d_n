<?php

declare(strict_types=1);

namespace App\Venta\Pago\Enlace;

use App\Venta\Excepcion\VentaRechazada;

/**
 * Margen de un enlace de cobro (ADR-077): un entero de 1 en adelante en
 * minutos, horas, días o meses, hasta 12 meses. Un mes es de calendario:
 * si el día no existe en el mes de llegada, vence el último día de ese mes
 * (31 de enero + 1 mes = 28 o 29 de febrero, no 3 de marzo).
 */
final readonly class Vigencia
{
    public const MAXIMO_MESES = 12;

    private function __construct(
        public int $cantidad,
        public UnidadVigencia $unidad,
    ) {}

    /** @throws VentaRechazada si no es un entero positivo o pasa de 12 meses */
    public static function de(mixed $cantidad, mixed $unidad): self
    {
        $unidad = is_string($unidad) ? UnidadVigencia::tryFrom($unidad) : null;
        if ($unidad === null) {
            throw new VentaRechazada("Elija si el margen es en minutos, horas, días o meses.", "vigencia_unidad");
        }
        $entero = filter_var($cantidad, FILTER_VALIDATE_INT);
        if ($entero === false || $entero < 1) {
            throw new VentaRechazada("El margen de tiempo es un número entero de 1 en adelante.", "vigencia_cantidad");
        }
        $vigencia = new self($entero, $unidad);
        $ahora = new \DateTimeImmutable("2000-01-01 00:00:00");
        // 12 meses no llegan a 600 000 minutos: así el cálculo no se desborda.
        if ($entero > 600_000 || $vigencia->expira($ahora) > (new self(self::MAXIMO_MESES, UnidadVigencia::MESES))->expira($ahora)) {
            throw new VentaRechazada(sprintf("Un enlace vale como mucho %d meses.", self::MAXIMO_MESES), "vigencia_maxima");
        }

        return $vigencia;
    }

    public function expira(\DateTimeImmutable $desde): \DateTimeImmutable
    {
        if ($this->unidad !== UnidadVigencia::MESES) {
            $segundos = $this->cantidad * match ($this->unidad) {
                UnidadVigencia::MINUTOS => 60,
                UnidadVigencia::HORAS => 3600,
                UnidadVigencia::DIAS => 86400,
            };

            // Por segundos y no con `+n days`: un día son 24 horas aunque cambie el horario de verano.
            return $desde->add(new \DateInterval("PT{$segundos}S"));
        }
        $meses = (int) $desde->format("Y") * 12 + (int) $desde->format("n") - 1 + $this->cantidad;
        $anio = intdiv($meses, 12);
        $mes = $meses % 12 + 1;
        $dia = min((int) $desde->format("j"), (int) (new \DateTimeImmutable(sprintf("%04d-%02d-01", $anio, $mes)))->format("t"));

        return $desde->setDate($anio, $mes, $dia);
    }

    /** «1 hora», «30 minutos», «2 meses». */
    public function texto(): string
    {
        return $this->unidad->texto($this->cantidad);
    }
}
