<?php

declare(strict_types=1);

namespace App\Venta\Pago\Cybersource;

use App\Entity\Enum\TipoDevolucion;
use App\Venta\Pago\Devolucion;
use Money\Money;
use Psr\Log\LoggerInterface;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;

/**
 * Devuelve un cobro (venta con captura) en Cybersource: la anulación
 * (`voids`) solo vale por el total y antes del cierre del lote diario; si ya
 * no se puede, o si es una parte, va el reembolso (`refunds`, hasta 180 días,
 * varios parciales hasta completar el total). La usan la pasarela (cobros sin
 * venta) y los reembolsos del personal (ADR-075).
 */
final class DevolucionCybersource
{
    private const RUTA_PAGOS = "/pts/v2/payments";

    public function __construct(
        private readonly ClienteCybersource $cliente,
        private readonly LoggerInterface $logger,
    ) {}

    /**
     * @param bool $anularPrimero intentar la anulación antes del reembolso (solo por el total)
     *
     * @throws TransportExceptionInterface sin respuesta: no se sabe si se devolvió
     */
    public function devolver(Comercio $comercio, string $id, Money $monto, bool $anularPrimero = true): Devolucion
    {
        $ruta = self::RUTA_PAGOS . "/" . rawurlencode($id);
        if ($anularPrimero) {
            [$codigo, $r] = $this->cliente->post($comercio, "{$ruta}/voids", ["clientReferenceInformation" => ["code" => $id]]);
            if ($codigo < 300 && in_array($r["status"] ?? null, ["VOIDED", "PENDING"], true)) {
                $this->logger->notice("Cybersource: pago {id} anulado.", ["id" => $id]);

                return new Devolucion(TipoDevolucion::ANULACION, true, self::id($r));
            }
        }
        [$codigo, $r] = $this->cliente->post($comercio, "{$ruta}/refunds", [
            "clientReferenceInformation" => ["code" => $id],
            "orderInformation" => ["amountDetails" => PasarelaCybersource::importe($monto)],
        ]);
        if ($codigo < 300 && in_array($r["status"] ?? null, ["PENDING", "REFUNDED", "TRANSMITTED"], true)) {
            $this->logger->notice("Cybersource: pago {id} reembolsado ({monto}).", ["id" => $id, "monto" => PasarelaCybersource::importe($monto)["totalAmount"]]);

            return new Devolucion(TipoDevolucion::REEMBOLSO, true, self::id($r));
        }
        $this->logger->warning("Cybersource: no aceptó devolver {id} (HTTP {codigo}): {respuesta}", [
            "id" => $id,
            "codigo" => $codigo,
            "respuesta" => PasarelaCybersource::paraLog($r),
        ]);

        return new Devolucion(TipoDevolucion::REEMBOLSO, false, self::id($r), self::motivo($codigo, $r));
    }

    /** @param array<string, mixed> $r */
    private static function id(array $r): ?string
    {
        return isset($r["id"]) && is_scalar($r["id"]) ? (string) $r["id"] : null;
    }

    /**
     * Por qué no la aceptó, para quien la pidió.
     *
     * @param array<string, mixed> $r
     */
    private static function motivo(int $codigo, array $r): string
    {
        $texto = $r["errorInformation"]["message"] ?? $r["message"] ?? null;
        $razon = $r["errorInformation"]["reason"] ?? $r["reason"] ?? $r["status"] ?? null;
        $partes = array_filter([is_string($razon) ? $razon : null, is_string($texto) ? $texto : null]);

        return mb_substr($partes !== [] ? implode(": ", $partes) : "HTTP {$codigo}", 0, 300);
    }
}
