<?php

declare(strict_types=1);

namespace App\Venta\Pago\Cybersource;

use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\Devolucion;
use App\Venta\Pago\Transacciones\BusquedaTransacciones;
use App\Venta\Pago\Transacciones\EstadoTransaccion;
use App\Venta\Pago\Transacciones\TransaccionPasarela;
use App\Venta\Pago\Transacciones\Transacciones;
use Money\Currency;
use Money\Money;
use Psr\Log\LoggerInterface;
use Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface;

/**
 * Transaction Search y Transaction Details de Cybersource (ADR-075), con el
 * comercio de cada empresa y la misma llave REST que cobra.
 *
 * - Búsqueda: `POST /tss/v2/searches` con una consulta por campos; los
 *   comodines solo valen al final, así que se busca por valores exactos.
 *   Pide `Accept: application/json` (con `hal+json` da 406) y las fechas en
 *   milisegundos Unix (las ISO dan «Date parsing failed»).
 * - Detalle: `GET /tss/v2/transactions/{id}` (solo con `hal+json`) y, de sus
 *   relacionadas (anulación, reembolsos), el detalle de cada una. No es en
 *   tiempo real: una transacción de hace minutos puede dar 404. Trae la fecha
 *   en `submitTimeUTC`; la búsqueda, en `submitTimeUtc`.
 */
final class TransaccionesCybersource implements Transacciones
{
    private const RUTA_BUSQUEDA = "/tss/v2/searches";
    private const RUTA_DETALLE = "/tss/v2/transactions/";
    private const MAXIMO_RELACIONADAS = 10;
    /** Una búsqueda puede tardar más que un cobro. */
    private const ESPERA_BUSQUEDA = 90;

    private const NOMBRES = [
        "ics_auth" => "Autorización",
        "ics_bill" => "Captura",
        "ics_void" => "Anulación",
        "ics_credit" => "Reembolso",
        "ics_auth_reversal" => "Reverso de la autorización",
        "ics_pa_setup" => "3-D Secure (inicio)",
        "ics_pa_enroll" => "3-D Secure (verificación)",
        "ics_pa_validate" => "3-D Secure (validación)",
        "ics_score" => "Análisis de riesgo",
        "ics_decision" => "Decisión de riesgo",
        "ics_dm_review" => "Revisión de riesgo",
    ];

    public function __construct(
        private readonly ClienteCybersource $cliente,
        private readonly CredencialesCybersource $credenciales,
        private readonly DevolucionCybersource $devolucion,
        private readonly LoggerInterface $logger,
    ) {}

    public function buscar(BusquedaTransacciones $busqueda): array
    {
        $comercio = $this->comercio($busqueda->empresa);
        try {
            [$codigo, $r] = $this->cliente->post($comercio, self::RUTA_BUSQUEDA, self::consulta($busqueda), self::ESPERA_BUSQUEDA, ClienteCybersource::JSON);
        } catch (TransportExceptionInterface $e) {
            $this->logger->warning("Cybersource: sin respuesta a la búsqueda de transacciones: {error}", ["error" => $e->getMessage()]);

            throw new VentaRechazada("Cybersource no respondió a la búsqueda. Intente de nuevo o acorte el rango de fechas.", "pasarela_sin_respuesta", 503);
        }
        self::exigir($codigo, $r);
        $resumenes = array_values(array_filter((array) ($r["_embedded"]["transactionSummaries"] ?? []), "is_array"));

        return [
            "items" => array_map(self::transaccion(...), $resumenes),
            "total" => (int) ($r["totalCount"] ?? count($resumenes)),
        ];
    }

    public function detalle(int $empresaId, string $id): ?TransaccionPasarela
    {
        $comercio = $this->comercio($empresaId);
        $r = $this->leer($comercio, $id);
        if ($r === null) {
            return null;
        }
        $relacionadas = [];
        foreach (array_slice(array_values(array_diff(self::relacionadas($r), [$id])), 0, self::MAXIMO_RELACIONADAS) as $otra) {
            $leida = $this->leer($comercio, $otra);
            if ($leida !== null) {
                $relacionadas[] = self::transaccion($leida);
            }
        }

        return self::transaccion($r)->conRelacionadas($relacionadas);
    }

    public function devolver(int $empresaId, string $id, Money $monto, bool $anularPrimero): Devolucion
    {
        return $this->devolucion->devolver($this->comercio($empresaId), $id, $monto, $anularPrimero);
    }

    /**
     * Cuerpo de la búsqueda: el rango desde la medianoche de Guatemala, en
     * milisegundos Unix (Cybersource no acepta fechas ISO en la consulta), y la
     * referencia (o el id), el correo (exacto: lo guarda como hash, sin
     * comodines ni mayúsculas), los últimos 4 y el monto si vienen.
     *
     * @return array<string, mixed>
     */
    public static function consulta(BusquedaTransacciones $b): array
    {
        $condiciones = [sprintf("submitTimeUtc:[%d TO %d}", $b->desde->getTimestamp() * 1000, $b->fin()->getTimestamp() * 1000)];
        if ($b->referencia !== null) {
            $condiciones[] = $b->esIdTransaccion() ? "id:{$b->referencia}" : sprintf('clientReferenceInformation.code:"%s"', $b->referencia);
        }
        if ($b->correo !== null) {
            $condiciones[] = sprintf('orderInformation.billTo.email:"%s"', $b->correo);
        }
        if ($b->ultimos4 !== null) {
            $condiciones[] = "paymentInformation.card.suffix:{$b->ultimos4}";
        }
        if ($b->centavos !== null) {
            $condiciones[] = sprintf("orderInformation.amountDetails.totalAmount:%d.%02d", intdiv($b->centavos, 100), $b->centavos % 100);
        }

        return [
            "save" => false,
            "name" => "FDN transacciones",
            "timezone" => "America/Guatemala",
            "query" => implode(" AND ", $condiciones),
            "offset" => ($b->pagina - 1) * BusquedaTransacciones::POR_PAGINA,
            "limit" => BusquedaTransacciones::POR_PAGINA,
            "sort" => "submitTimeUtc:desc",
        ];
    }

    /**
     * Una transacción de la búsqueda o del detalle (los mismos campos).
     *
     * @param array<string, mixed> $r
     */
    public static function transaccion(array $r): TransaccionPasarela
    {
        $aplicaciones = [];
        foreach ((array) ($r["applicationInformation"]["applications"] ?? []) as $a) {
            if (!is_array($a) || !isset($a["name"]) || !is_string($a["name"])) {
                continue;
            }
            $aplicaciones[] = [
                "codigo" => $a["name"],
                "nombre" => self::NOMBRES[$a["name"]] ?? $a["name"],
                "exito" => (string) ($a["rCode"] ?? "") === "1" || ($a["rFlag"] ?? null) === "SOK",
                "motivo" => self::texto($a["rMessage"] ?? null, 200),
            ];
        }
        $tarjeta = (array) ($r["paymentInformation"]["card"] ?? []);
        $ultimos4 = self::texto($tarjeta["suffix"] ?? null);
        $autenticacion = (array) ($r["consumerAuthenticationInformation"] ?? []);

        return new TransaccionPasarela(
            id: (string) self::texto($r["id"] ?? null),
            fecha: self::fecha($r["submitTimeUtc"] ?? $r["submitTimeUTC"] ?? null),
            referencia: self::texto($r["clientReferenceInformation"]["code"] ?? null),
            monto: self::monto((array) ($r["orderInformation"]["amountDetails"] ?? [])),
            estado: EstadoTransaccion::de($aplicaciones),
            aplicaciones: $aplicaciones,
            marca: match ((string) ($tarjeta["type"] ?? "")) {
                "001" => "visa",
                "002" => "mastercard",
                "" => null,
                default => "otra",
            },
            ultimos4: $ultimos4 !== null && preg_match('/^\d{4}$/', $ultimos4) ? $ultimos4 : null,
            autorizacion: self::texto($r["processorInformation"]["approvalCode"] ?? null),
            eci: self::texto($autenticacion["eciRaw"] ?? $autenticacion["eci"] ?? null),
            riesgo: self::texto($r["riskInformation"]["profile"]["decision"] ?? null),
            puntaje: self::texto($r["riskInformation"]["score"]["result"] ?? null),
        );
    }

    /**
     * Ids de las relacionadas (`_links.relatedTransactions`).
     *
     * @param array<string, mixed> $r
     *
     * @return list<string>
     */
    public static function relacionadas(array $r): array
    {
        $ids = [];
        foreach ((array) ($r["_links"]["relatedTransactions"] ?? []) as $enlace) {
            $href = is_array($enlace) ? ($enlace["href"] ?? null) : null;
            if (is_string($href) && preg_match('#/tss/v2/transactions/([A-Za-z0-9]+)#', $href, $m)) {
                $ids[] = $m[1];
            }
        }

        return array_values(array_unique($ids));
    }

    /** @return array<string, mixed>|null null si todavía no está (404) */
    private function leer(Comercio $comercio, string $id): ?array
    {
        if (!preg_match('/^[A-Za-z0-9]{1,40}$/', $id)) {
            throw new VentaRechazada("El id de la transacción no es válido.", "transaccion_invalida", 400);
        }
        try {
            [$codigo, $r] = $this->cliente->get($comercio, self::RUTA_DETALLE . $id);
        } catch (TransportExceptionInterface $e) {
            $this->logger->warning("Cybersource: sin respuesta al detalle de {id}: {error}", ["id" => $id, "error" => $e->getMessage()]);

            throw new VentaRechazada("Cybersource no respondió. Intente de nuevo en un momento.", "pasarela_sin_respuesta", 503);
        }
        if ($codigo === 404) {
            return null;
        }
        self::exigir($codigo, $r);

        return $r;
    }

    private function comercio(int $empresaId): Comercio
    {
        try {
            return $this->credenciales->de($empresaId);
        } catch (\RuntimeException $e) {
            throw new VentaRechazada($e->getMessage(), "sin_comercio", 409, previa: $e);
        }
    }

    /**
     * @param array<string, mixed> $r
     *
     * @throws VentaRechazada si no es una respuesta correcta
     */
    private static function exigir(int $codigo, array $r): void
    {
        if ($codigo < 300) {
            return;
        }
        if (in_array($codigo, [401, 403], true)) {
            throw new VentaRechazada("Cybersource no aceptó la llave del comercio. Revise que tenga acceso a Transaction Search en el Business Center.", "pasarela_credenciales", 502);
        }
        $motivo = self::texto($r["errorInformation"]["message"] ?? $r["message"] ?? $r["reason"] ?? null, 200);
        if ($codigo < 500) {
            throw new VentaRechazada("Cybersource no aceptó la consulta" . ($motivo !== null ? ": {$motivo}" : " (HTTP {$codigo})."), "pasarela_rechazo", 422);
        }

        throw new VentaRechazada("Cybersource tuvo un error (HTTP {$codigo}). Intente de nuevo en un momento.", "pasarela_error", 503);
    }

    /** @param array<string, mixed> $importe */
    private static function monto(array $importe): ?Money
    {
        $total = self::texto($importe["totalAmount"] ?? null);
        $moneda = self::texto($importe["currency"] ?? null);
        if ($total === null || $moneda === null || !preg_match('/^[A-Z]{3}$/', $moneda) || !preg_match('/^(-?)(\d+)(?:\.(\d{1,2}))?$/', $total, $m)) {
            return null;
        }
        $centavos = (int) $m[2] * 100 + (int) str_pad($m[3] ?? "", 2, "0");

        return new Money($m[1] === "-" ? -$centavos : $centavos, new Currency($moneda));
    }

    private static function fecha(mixed $v): ?\DateTimeImmutable
    {
        if (!is_string($v) || $v === "") {
            return null;
        }
        try {
            return (new \DateTimeImmutable($v))->setTimezone(new \DateTimeZone("America/Guatemala"));
        } catch (\Exception) {
            return null;
        }
    }

    private static function texto(mixed $v, int $max = 100): ?string
    {
        if (!is_scalar($v) || (string) $v === "") {
            return null;
        }

        return mb_substr((string) $v, 0, $max);
    }
}
