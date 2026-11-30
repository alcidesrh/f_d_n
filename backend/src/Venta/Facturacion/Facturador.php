<?php

declare(strict_types=1);

namespace App\Venta\Facturacion;

use App\Entity\BoletoVenta;
use App\Entity\Empresa;
use App\Entity\EnlaceCobro;
use App\Entity\Encomienda;
use App\Entity\Enum\CanalVenta;
use App\Entity\Enum\EstadoEncomienda;
use App\Entity\Estacion;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Establecimiento;
use App\Entity\Factura;
use App\Venta\ReglasBoletos;
use Doctrine\ORM\EntityManagerInterface;
use Money\Money;
use Psr\Clock\ClockInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Arma el DTE de una venta, lo manda a certificar y deja la `Factura` en la
 * venta (sin hacer flush: lo decide quien llama, dentro de su transacción).
 */
final class Facturador
{
    public function __construct(
        private readonly CertificadorFel $certificador,
        private readonly EntityManagerInterface $em,
        private readonly ClockInterface $reloj,
        private readonly EmisorEnLinea $emisorEnLinea = new EmisorEnLinea(),
    ) {}

    /**
     * @param bool $reemision factura nueva de una venta cuya factura ya se anuló (con los datos actuales del cliente)
     *
     * @throws CertificacionFallida
     */
    public function certificar(BoletoVenta $venta, bool $reemision = false): Factura
    {
        $solicitud = $this->solicitud($venta, $reemision);
        $factura = $this->factura($solicitud, $this->certificador->certificar($solicitud));
        $venta->certificar($factura);

        return $factura;
    }

    /**
     * Factura propia de una encomienda (pagada al recibirla o por cobrar al
     * entregarla, ADR-035), al `clienteFactura`. Sin flush.
     *
     * @throws CertificacionFallida
     */
    public function certificarEncomienda(Encomienda $encomienda): Factura
    {
        $solicitud = $this->solicitudEncomienda($encomienda);
        $factura = $this->factura($solicitud, $this->certificador->certificar($solicitud));
        $encomienda->certificar($factura);

        return $factura;
    }

    /**
     * Factura de un enlace de cobro pagado (ADR-077), a su titular. Sin flush.
     *
     * @throws CertificacionFallida
     */
    public function certificarEnlace(EnlaceCobro $enlace): Factura
    {
        $solicitud = $this->solicitudEnlace($enlace);
        $factura = $this->factura($solicitud, $this->certificador->certificar($solicitud));
        $enlace->certificar($factura);

        return $factura;
    }

    private function factura(SolicitudDte $solicitud, DteCertificado $dte): Factura
    {
        return (new Factura())
            ->setDte((string) $dte->numero)
            ->setUuid(Uuid::fromString($dte->uuid))
            ->setSerie($dte->serie)
            ->setFecha(\DateTime::createFromImmutable($solicitud->fechaEmision))
            ->setFechaCertificacion($dte->fechaCertificacion)
            ->setEmisorNit($solicitud->emisorNit)
            ->setEmisorNombre($solicitud->emisorNombre)
            ->setEmisorNombreComercial($dte->emisorNombreComercial)
            ->setEstablecimientoCodigo($dte->establecimientoCodigo)
            ->setReceptopNit($solicitud->receptorNit)
            ->setReceptorNombre($solicitud->receptorNombre)
            ->setCertificadorNit($dte->certificadorNit)
            ->setCertificadorNombre($dte->certificadorNombre)
            ->setTotal($solicitud->total)
            ->setUrlPdf($dte->urlPdf)
            ->setXml($dte->xml);
    }

    /**
     * Anula la factura certificada de la venta en el certificador y la marca
     * anulada (sin hacer flush). Si ya estaba anulada no vuelve a llamarlo:
     * sirve para reintentar una anulación que se quedó a medias. La venta
     * cuenta la anulación: su próxima factura lleva otro código interno.
     *
     * @throws CertificacionFallida si el certificador no la anuló
     */
    public function anular(BoletoVenta $venta, string $motivo): ?Factura
    {
        $factura = $venta->getFactura();
        if ($factura === null || $factura->isAnulada()) {
            return $factura;
        }
        $this->anularFactura($factura, $motivo);
        $venta->contarFacturaAnulada();

        return $factura;
    }

    /**
     * Código interno de la próxima factura de la venta: `FDN-VENTA-{id}` y,
     * tras anular `n` facturas, `FDN-VENTA-{id}-R{n}`. El certificador
     * rechaza un código ya certificado (ESW-025): un reintento de la misma
     * factura no la duplica, y la de una reemisión no choca con la anulada.
     */
    public static function referencia(BoletoVenta $venta): string
    {
        $anuladas = $venta->getFacturasAnuladas();

        return $anuladas === 0
            ? sprintf("FDN-VENTA-%d", $venta->getId())
            : sprintf("FDN-VENTA-%d-R%d", $venta->getId(), $anuladas);
    }

    /**
     * Igual que `anular()` para cualquier factura (la de una encomienda).
     *
     * @throws CertificacionFallida si el certificador no la anuló
     */
    public function anularFactura(?Factura $factura, string $motivo): ?Factura
    {
        if ($factura === null || $factura->isAnulada()) {
            return $factura;
        }
        $ahora = $this->reloj->now();
        $this->certificador->anular(new SolicitudAnulacion(
            uuid: (string) $factura->getUuid()?->toRfc4122(),
            emisorNit: (string) $factura->getEmisorNit(),
            receptorNit: (string) $factura->getReceptopNit(),
            fechaEmision: \DateTimeImmutable::createFromMutable($factura->getFecha()),
            fechaAnulacion: $ahora,
            motivo: $motivo,
        ));
        $factura->marcarAnulada($motivo, $ahora);

        return $factura;
    }

    /**
     * Los boletos anulados o reasignados no se facturan (el reasignado tiene
     * su reemplazo en la misma venta, al mismo precio).
     */
    public function solicitud(BoletoVenta $venta, bool $reemision = false): SolicitudDte
    {
        $boletos = array_values(array_filter(
            $venta->getAsientos()->toArray(),
            static fn($b) => !in_array($b->getEstado(), [EstadoBoletoAsiento::ANULADO, EstadoBoletoAsiento::REASIGNADO], true),
        ));
        if ($boletos === []) {
            throw new \LogicException("Una venta sin boletos no se factura.");
        }
        $empresa = $boletos[0]->getSalida()->getEmpresa();
        if ($empresa === null || !$empresa->getNit()) {
            throw new CertificacionFallida(
                "La empresa del salida no tiene NIT configurado: no se puede facturar.",
                false,
                "emisor_sin_nit",
            );
        }
        if ($venta->getCanal() === CanalVenta::WEB) {
            $empresa = $this->emisorEnLinea($empresa);
        }

        $items = [];
        foreach ($boletos as $b) {
            $precio = $b->getPrecio() ?? new Money(0, $venta->getTotal()->getCurrency());
            $items[] = new ItemDte(
                sprintf(
                    "Boleto %s - %s, asiento %d, salida %s",
                    $b->getTrayecto()->getOrigen()->getNombre(),
                    $b->getTrayecto()->getDestino()->getNombre(),
                    $b->getAsiento()->getNumero(),
                    $b->getSalida()->getFecha()->format("d/m/Y H:i"),
                ),
                1,
                $precio,
                $precio,
                $b->getAsiento()->getNumero(),
                $b->getCliente()?->getNombreCompleto(),
            );
        }
        // Encomiendas del pasajero (ADR-035): un renglón por encomienda.
        foreach ($venta->getEncomiendas() as $e) {
            if ($e->getEstado() !== EstadoEncomienda::ANULADA && !$e->getTotal()->isZero()) {
                $items[] = self::itemEncomienda($e);
            }
        }
        // Penalizaciones por modificar la compra en la página: ya están en el total.
        $cargo = $venta->getCargoModificacion();
        if ($cargo->isPositive()) {
            $items[] = new ItemDte("Cargo por modificación de la compra", 1, $cargo, $cargo);
        }
        $trayecto = $boletos[0]->getTrayecto();

        $cliente = $venta->getCliente();
        $nit = self::normalizarNit($cliente?->getNit());

        // En contingencia el documento se emitió al vender (con su número de acceso); una reemisión es un documento nuevo,
        // también la que reintenta la tarea de pendientes cuando la anterior se anuló y la nueva no salió.
        $reemision = $reemision || $venta->getFacturasAnuladas() > 0;
        $contingencia = !$reemision && $venta->getNumeroAcceso() !== null && $venta->getCreada() !== null;

        return new SolicitudDte(
            referenciaInterna: self::referencia($venta),
            fechaEmision: $contingencia
                ? \DateTimeImmutable::createFromMutable($venta->getCreada())
                : $this->reloj->now(),
            emisorNit: $empresa->getNit(),
            emisorNombre: $empresa->getNombre(),
            emisorDireccion: $empresa->getDireccion(),
            establecimiento: $venta->getEstacion()?->getNombre()
                ?? ($venta->getAgencia()?->getNombre() ?? "Venta en línea"),
            receptorNit: $nit,
            receptorNombre: $venta->getNombreFactura() ?: ($nit === "CF"
                ? ($cliente?->getNombreCompleto() ?: "Consumidor final")
                : ($cliente?->getNombreCompleto() ?: "Sin nombre")),
            receptorCorreo: $venta->isEnviarCorreo() ? $cliente?->getEmail() : null,
            items: $items,
            total: ReglasBoletos::totalFacturable($venta),
            establecimientoCodigo: $this->establecimiento($empresa, $venta->getEstacion())->getCodigo(),
            afiliacionIva: $empresa->getAfiliacionIva(),
            frases: $empresa->frases(),
            numeroAcceso: $reemision ? null : $venta->getNumeroAcceso(),
            ruta: sprintf("%s - %s", $trayecto->getOrigen()->getNombre(), $trayecto->getDestino()->getNombre()),
        );
    }

    /**
     * Huella de lo que se enviaría hoy al certificador por la venta (emisor,
     * receptor, renglones y total; sin la fecha de emisión): si cambia tras
     * modificar la compra, la factura vigente ya no la describe y se
     * reemite. Null si la venta no se puede facturar.
     */
    public function huella(BoletoVenta $venta): ?string
    {
        try {
            $s = $this->solicitud($venta);
        } catch (CertificacionFallida|\LogicException) {
            return null;
        }

        return hash("sha256", json_encode([
            $s->emisorNit,
            $s->establecimientoCodigo,
            $s->receptorNit,
            $s->receptorNombre,
            $s->receptorCorreo,
            $s->total->getAmount(),
            $s->total->getCurrency()->getCode(),
            array_map(static fn(ItemDte $i) => [$i->descripcion, $i->cantidad, $i->precioUnitario->getAmount(), $i->total->getAmount(), $i->asiento, $i->pasajero], $s->items),
        ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
    }

    /**
     * Una factura por encomienda con un solo renglón (su total ya con el
     * descuento por bultos): «Encomienda 00000123 Guatemala - Flores: …».
     */
    public function solicitudEncomienda(Encomienda $encomienda): SolicitudDte
    {
        $empresa = $encomienda->getEmpresa();
        if ($empresa === null || !$empresa->getNit()) {
            throw new CertificacionFallida("La empresa de la encomienda no tiene NIT configurado: no se puede facturar.", false, "emisor_sin_nit");
        }
        $cliente = $encomienda->getClienteFactura() ?? $encomienda->getRemitente();
        $nit = self::normalizarNit($cliente?->getNit());
        // Donde se cobra: la estación donde se recibió (pagada) o la del destino al entregarla (por cobrar).
        $estacion = $encomienda->getEntregadaEn() !== null && $encomienda->getDestino() instanceof Estacion
            ? $encomienda->getDestino()
            : $encomienda->getEstacion();
        $contingencia = $encomienda->getNumeroAcceso() !== null;

        return new SolicitudDte(
            referenciaInterna: sprintf("FDN-ENCOMIENDA-%d", $encomienda->getId()),
            fechaEmision: $contingencia
                ? ($encomienda->getEntregadaEn() ?? $encomienda->getCreada())
                : $this->reloj->now(),
            emisorNit: $empresa->getNit(),
            emisorNombre: $empresa->getNombre(),
            emisorDireccion: $empresa->getDireccion(),
            establecimiento: $estacion?->getNombre() ?? "Encomiendas",
            receptorNit: $nit,
            receptorNombre: $nit === "CF"
                ? ($cliente?->getNombreCompleto() ?: "Consumidor final")
                : ($cliente?->getNombreCompleto() ?: "Sin nombre"),
            receptorCorreo: null,
            items: [self::itemEncomienda($encomienda)],
            total: $encomienda->getTotal(),
            establecimientoCodigo: $this->establecimiento($empresa, $estacion)->getCodigo(),
            afiliacionIva: $empresa->getAfiliacionIva(),
            frases: $empresa->frases(),
            numeroAcceso: $encomienda->getNumeroAcceso(),
            ruta: sprintf("%s - %s", $encomienda->getOrigen()?->getNombre(), $encomienda->getDestino()?->getNombre()),
        );
    }

    /**
     * Un solo renglón con el concepto que escribió quien pagó, por lo que
     * pagó. Factura quien factura las ventas en línea de la empresa: es un
     * cobro en línea con su comercio.
     */
    public function solicitudEnlace(EnlaceCobro $enlace): SolicitudDte
    {
        $pago = $enlace->getPago() ?? throw new \LogicException("Un enlace sin pagar no se factura.");
        if (!$enlace->isFacturar()) {
            throw new \LogicException("Este enlace no lleva factura.");
        }
        $empresa = $enlace->getEmpresa();
        if (!$empresa->getNit()) {
            throw new CertificacionFallida("La empresa del enlace no tiene NIT configurado: no se puede facturar.", false, "emisor_sin_nit");
        }
        $empresa = $this->emisorEnLinea($empresa);
        $nit = self::normalizarNit($enlace->getReceptorNit());

        return new SolicitudDte(
            referenciaInterna: sprintf("FDN-ENLACE-%d", $enlace->getId()),
            fechaEmision: $this->reloj->now(),
            emisorNit: $empresa->getNit(),
            emisorNombre: $empresa->getNombre(),
            emisorDireccion: $empresa->getDireccion(),
            establecimiento: "Cobro por enlace",
            receptorNit: $nit,
            receptorNombre: $enlace->getReceptorNombre() ?: ($nit === "CF" ? "Consumidor final" : "Sin nombre"),
            receptorCorreo: $enlace->getReceptorCorreo(),
            items: [new ItemDte($pago->getConcepto(), 1, $pago->getMonto(), $pago->getMonto())],
            total: $pago->getMonto(),
            establecimientoCodigo: $this->establecimiento($empresa, null)->getCodigo(),
            afiliacionIva: $empresa->getAfiliacionIva(),
            frases: $empresa->frases(),
        );
    }

    /** La empresa que factura una venta en línea de `$empresa` (ella misma, salvo regla de `EmisorEnLinea`). */
    private function emisorEnLinea(Empresa $empresa): Empresa
    {
        $nit = $this->emisorEnLinea->para($empresa->getNit());
        if ($nit === null) {
            return $empresa;
        }
        foreach ($this->em->getRepository(Empresa::class)->findAll() as $candidata) {
            if ($candidata->getNit() !== null && EmisorEnLinea::normalizar($candidata->getNit()) === $nit) {
                return $candidata;
            }
        }

        throw new CertificacionFallida(
            sprintf("Las ventas en línea de %s se facturan con el NIT %s, pero no hay empresa con ese NIT.", $empresa->getNombreCorto(), $nit),
            false,
            "emisor_en_linea_inexistente",
        );
    }

    private static function itemEncomienda(Encomienda $e): ItemDte
    {
        $articulos = implode("; ", array_map(static fn($a) => $a->getResumen(), $e->getArticulos()->toArray()));

        return new ItemDte(
            mb_substr(sprintf("Encomienda %s %s - %s: %s", $e->getCodigo(), $e->getOrigen()?->getNombre(), $e->getDestino()?->getNombre(), $articulos), 0, 500),
            1,
            $e->getTotal(),
            $e->getTotal(),
        );
    }

    /** El de la estación que vende o, si no tiene, el por defecto de la empresa. */
    private function establecimiento(Empresa $empresa, ?Estacion $estacion): Establecimiento
    {
        $repo = $this->em->getRepository(Establecimiento::class);
        $propio = $estacion !== null
            ? $repo->findOneBy(["empresa" => $empresa, "estacion" => $estacion])
            : null;

        return $propio
            ?? $repo->findOneBy(["empresa" => $empresa, "estacion" => null])
            ?? throw new CertificacionFallida(
                sprintf("La empresa %s no tiene establecimiento FEL configurado: no se puede facturar.", $empresa->getNombreCorto()),
                false,
                "sin_establecimiento",
            );
    }

    /** Número de acceso de contingencia de la SAT: 9 dígitos al azar. */
    public static function nuevoNumeroAcceso(): int
    {
        return random_int(100000000, 999999999);
    }

    /** La SAT no admite facturar a consumidor final (CF) desde este monto. */
    public const TOPE_CONSUMIDOR_FINAL = 250000;

    /** NIT sin guiones ni espacios, en mayúsculas; vacío = consumidor final (`CF`). */
    public static function normalizarNit(?string $nit): string
    {
        $nit = strtoupper(preg_replace('/[\s-]+/', '', (string) $nit) ?? "");

        return $nit === "" || $nit === "C/F" ? "CF" : $nit;
    }
}
