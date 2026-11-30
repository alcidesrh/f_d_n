<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Entity\Enum\EstadoReembolso;
use App\Entity\Enum\TipoDevolucion;
use App\Entity\ReembolsoPago;
use App\Entity\Usuario;
use App\Venta\Excepcion\VentaRechazada;

/**
 * Qué pasó con una devolución que quedó sin respuesta (`incierto`, ADR-075):
 * la pasarela no contestó y no se sabe si el dinero salió. Puro, sobre las
 * filas en memoria; guardar es de `Reembolsos`.
 *
 * - Salió si entre las relacionadas del cobro hay una anulación o un
 *   reembolso aprobado por el mismo monto, pedido después de la fila, que no
 *   es de otra fila: queda aprobada con su id (`confirmar`).
 * - Si pasada la `ESPERA_MINUTOS` no aparece, alguien con `pago.reembolsar`
 *   la marca como «no salió», con su motivo: queda rechazada y deja de contar
 *   en el tope (`marcarNoSalio`).
 */
final class DevolucionIncierta
{
    /** Lo que se le da a la pasarela para mostrar la devolución antes de dejar marcarla como «no salió». */
    public const ESPERA_MINUTOS = 30;

    /** Diferencia aceptada entre el reloj del servidor y el de la pasarela. */
    private const MARGEN_RELOJ_SEGUNDOS = 60;

    /**
     * Las inciertas que las relacionadas del cobro muestran quedan aprobadas.
     * Si dos pueden ser la misma relacionada (mismo monto), se la queda la que
     * se pidió más cerca de ella.
     *
     * @param list<ReembolsoPago> $filas todas las del cobro: las que no son inciertas dicen qué relacionadas ya tienen dueño
     *
     * @return list<ReembolsoPago> las que se confirmaron
     */
    public static function confirmar(array $filas, TransaccionPasarela $cobro): array
    {
        $inciertas = [];
        $usadas = [];
        foreach ($filas as $f) {
            if ($f->getEstado() === EstadoReembolso::INCIERTO) {
                $inciertas[] = $f;
            } elseif ($f->getReferencia() !== null) {
                $usadas[$f->getReferencia()] = true;
            }
        }
        $pares = [];
        foreach ($inciertas as $i => $f) {
            foreach ($cobro->relacionadas as $j => $r) {
                $distancia = isset($usadas[$r->id]) ? null : self::distancia($r, $f, $cobro);
                if ($distancia !== null) {
                    $pares[] = [$distancia, $i, $j];
                }
            }
        }
        sort($pares);

        $confirmadas = [];
        $tomadas = [];
        foreach ($pares as [, $i, $j]) {
            if (isset($confirmadas[$i]) || isset($tomadas[$j])) {
                continue;
            }
            $r = $cobro->relacionadas[$j];
            $anulacion = $r->estado === EstadoTransaccion::ANULACION;
            $inciertas[$i]->resolver(
                EstadoReembolso::APROBADO,
                sprintf("La pasarela muestra %s %s entre las relacionadas del cobro.", $anulacion ? "la anulación" : "el reembolso", $r->id),
                tipo: $anulacion ? TipoDevolucion::ANULACION : TipoDevolucion::REEMBOLSO,
                referencia: $r->id,
            );
            $confirmadas[$i] = $inciertas[$i];
            $tomadas[$j] = true;
        }

        return array_values($confirmadas);
    }

    /** Desde cuándo se puede marcar como «no salió». */
    public static function marcableDesde(ReembolsoPago $f): \DateTimeImmutable
    {
        return $f->getCreado()->modify(sprintf("+%d minutes", self::ESPERA_MINUTOS));
    }

    /** Por qué no se puede marcar como «no salió», o null. */
    public static function impedimento(ReembolsoPago $f, string $motivo, \DateTimeImmutable $ahora): ?VentaRechazada
    {
        $mensaje = match ($f->getEstado()) {
            EstadoReembolso::INCIERTO => null,
            EstadoReembolso::ENVIADO => "Esta devolución todavía espera la respuesta de la pasarela.",
            EstadoReembolso::APROBADO => "Esta devolución ya está aprobada: el dinero salió.",
            EstadoReembolso::RECHAZADO => "Esta devolución ya está rechazada: no cuenta en el tope.",
        };
        if ($mensaje !== null) {
            return new VentaRechazada($mensaje, "devolucion_resuelta", 409);
        }
        if (mb_strlen(trim($motivo)) < 5) {
            return new VentaRechazada("Escriba por qué marca la devolución como «no salió».", "motivo_requerido");
        }
        if ($ahora < self::marcableDesde($f)) {
            return new VentaRechazada(
                sprintf("Espere hasta las %s: la pasarela tarda unos minutos en mostrar las devoluciones.", self::marcableDesde($f)->format("H:i")),
                "devolucion_reciente",
                409,
            );
        }

        return null;
    }

    /**
     * Marca `$fila` como «no salió», salvo que las relacionadas del cobro la
     * muestren: entonces queda aprobada. Las demás inciertas que muestren
     * quedan aprobadas también.
     *
     * @param list<ReembolsoPago> $filas todas las del cobro, `$fila` incluida
     *
     * @throws VentaRechazada si todavía no se puede marcar
     */
    public static function marcarNoSalio(array $filas, ReembolsoPago $fila, TransaccionPasarela $cobro, Usuario $usuario, string $motivo, \DateTimeImmutable $ahora): void
    {
        $impedimento = self::impedimento($fila, $motivo, $ahora);
        if ($impedimento !== null) {
            throw $impedimento;
        }
        self::confirmar($filas, $cobro);
        if ($fila->getEstado() === EstadoReembolso::INCIERTO) {
            $fila->resolver(EstadoReembolso::RECHAZADO, trim($motivo), $usuario);
        }
    }

    /** Segundos entre la fila y la relacionada, si la relacionada puede ser esa devolución; si no, null. */
    private static function distancia(TransaccionPasarela $r, ReembolsoPago $f, TransaccionPasarela $cobro): ?int
    {
        if ($r->fecha === null || !in_array($r->estado, [EstadoTransaccion::ANULACION, EstadoTransaccion::REEMBOLSO], true)) {
            return null;
        }
        // Una anulación devuelve todo el cobro, aunque la pasarela no diga el monto.
        $monto = $r->monto ?? ($r->estado === EstadoTransaccion::ANULACION ? $cobro->monto : null);
        if ($monto === null || !$monto->equals($f->getMonto())) {
            return null;
        }
        $segundos = $r->fecha->getTimestamp() - $f->getCreado()->getTimestamp();

        return $segundos >= -self::MARGEN_RELOJ_SEGUNDOS ? abs($segundos) : null;
    }
}
