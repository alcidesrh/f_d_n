<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

/**
 * Qué es una transacción de la pasarela según sus aplicaciones (`ics_auth`,
 * `ics_bill`, `ics_void`, `ics_credit`…) y, en el detalle de un cobro, lo
 * que le pasó después según sus relacionadas (ADR-075).
 */
enum EstadoTransaccion: string
{
    case AUTORIZADA = "autorizada";
    case COBRADA = "cobrada";
    case RECHAZADA = "rechazada";
    /** Solo 3-D Secure (sin cobro). */
    case AUTENTICACION = "autenticacion";
    /** La transacción es la anulación de otra. */
    case ANULACION = "anulacion";
    /** La transacción es un reembolso de otra. */
    case REEMBOLSO = "reembolso";
    case REVERSO = "reverso";
    /** Un cobro con una anulación aprobada en sus relacionadas. */
    case ANULADA = "anulada";
    /** Un cobro reembolsado por completo. */
    case REEMBOLSADA = "reembolsada";
    case REEMBOLSADA_PARCIAL = "reembolsada_parcial";
    case OTRA = "otra";

    /**
     * El de una transacción por sus aplicaciones: lo que devuelve o revierte
     * manda sobre el cobro; un cobro o autorización fallidos, rechazada.
     *
     * @param list<array{codigo: string, exito: bool}> $aplicaciones
     */
    public static function de(array $aplicaciones): self
    {
        $exito = [];
        $fallo = [];
        foreach ($aplicaciones as $a) {
            if ($a["exito"]) {
                $exito[$a["codigo"]] = true;
            } else {
                $fallo[$a["codigo"]] = true;
            }
        }
        foreach (["ics_credit" => self::REEMBOLSO, "ics_void" => self::ANULACION, "ics_auth_reversal" => self::REVERSO] as $codigo => $estado) {
            if (isset($exito[$codigo]) || isset($fallo[$codigo])) {
                return isset($exito[$codigo]) ? $estado : self::RECHAZADA;
            }
        }
        if (isset($fallo["ics_auth"]) || isset($fallo["ics_bill"])) {
            return self::RECHAZADA;
        }
        if (isset($exito["ics_bill"])) {
            return self::COBRADA;
        }
        if (isset($exito["ics_auth"])) {
            return self::AUTORIZADA;
        }
        foreach (["ics_pa_enroll", "ics_pa_validate", "ics_pa_setup"] as $codigo) {
            if (isset($exito[$codigo]) || isset($fallo[$codigo])) {
                return self::AUTENTICACION;
            }
        }

        return self::OTRA;
    }

    /** Lo que se puede devolver de ella: un cobro o una autorización vigentes. */
    public function esCobro(): bool
    {
        return in_array($this, [self::COBRADA, self::AUTORIZADA, self::REEMBOLSADA_PARCIAL], true);
    }
}
