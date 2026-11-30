<?php

declare(strict_types=1);

namespace App\Venta\Pago\Enlace;

use App\Entity\EnlaceCobro;
use App\Entity\Enum\EstadoFacturacion;
use App\Entity\Enum\EstadoPagoEnlace;
use App\Entity\PagoEnlace;
use App\Venta\Boleto\DatosBoleto;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Facturacion\CertificacionFallida;
use App\Venta\Facturacion\Facturador;
use App\Venta\Pago\Continuacion;
use App\Venta\Pago\DireccionFacturacion;
use App\Venta\Pago\Navegador;
use App\Venta\Pago\PagoIncierto;
use App\Venta\Pago\PasarelaPago;
use App\Venta\Pago\ResultadoPago;
use App\Venta\Pago\SolicitudPago;
use App\Venta\Pago\Tarjeta;
use App\Venta\ReglasVenta;
use App\Venta\Transaccion;
use Doctrine\DBAL\LockMode;
use Doctrine\ORM\EntityManagerInterface;
use Money\Money;
use Psr\Clock\ClockInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Pago de un enlace de cobro desde la página (ADR-077), con los pasos de
 * 3-D Secure que pida la pasarela, como `CompraWeb`: cobra el comercio de
 * la empresa del enlace y, si lleva factura, la certifica a su titular.
 *
 * Un enlace se paga una vez. Si dos intentos se aprueban a la vez (dos
 * pestañas), el segundo se devuelve en el momento. El dinero manda: si la
 * factura falla después de cobrar, el enlace queda pagado con la factura
 * pendiente (`CertificacionPendientes` reintenta).
 */
final class CobroPorEnlace
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Transaccion $transaccion,
        private readonly PasarelaPago $pasarela,
        private readonly Facturador $facturador,
        private readonly ReglasVenta $reglas,
        private readonly ClockInterface $reloj,
        private readonly LoggerInterface $logger,
    ) {}

    /** @throws VentaRechazada 404 si no existe */
    public function enlace(Uuid $token): EnlaceCobro
    {
        return $this->em->getRepository(EnlaceCobro::class)->findOneBy(["token" => $token])
            ?? throw new VentaRechazada("Este enlace de cobro no existe. Revise que lo copió completo.", "no_encontrado", 404);
    }

    /**
     * Lo que muestra el formulario: la empresa, hasta cuándo vale, su
     * estado, a quién se factura y el monto máximo (y, pagado, el resultado).
     *
     * @return array<string, mixed>
     */
    public function consultar(Uuid $token): array
    {
        $enlace = $this->enlace($token);
        $pago = $enlace->getPago();
        $maximo = $this->maximo($enlace);

        return [
            "empresa" => $enlace->getEmpresa()->getNombreCorto(),
            "estado" => $enlace->estado($this->reloj->now()),
            "expira" => $enlace->getExpira()->format(\DATE_ATOM),
            "factura" => $enlace->isFacturar() ? ["nit" => $enlace->getReceptorNit(), "nombre" => $enlace->getReceptorNombre()] : null,
            "maximo" => DatosBoleto::importe($maximo),
            "pago" => $pago !== null ? $this->resultado($enlace, $pago) : null,
        ];
    }

    /** Empresa que cobra el enlace (para la huella del dispositivo). */
    public function empresaDe(Uuid $token): ?int
    {
        return $this->em->getRepository(EnlaceCobro::class)->findOneBy(["token" => $token])?->getEmpresa()->getId();
    }

    /**
     * Inicia el pago o, con `$continuar` (lo que envió el navegador tras un
     * paso de 3-D Secure), sigue el último intento. En cada paso la página
     * vuelve a enviar la tarjeta: nunca se guarda.
     *
     * @param array<string, string>|null $continuar
     *
     * @return array<string, mixed> `{ estado: "completado", pago }` o el paso del navegador (`ResultadoPago::paraNavegador()`)
     *
     * @throws VentaRechazada
     */
    public function pagar(
        Uuid $token,
        SolicitudCobro $solicitud,
        Tarjeta $tarjeta,
        DireccionFacturacion $direccion,
        string $urlRetorno,
        Navegador $navegador,
        ?array $continuar = null,
    ): array {
        $enlace = $this->enlace($token);

        if ($continuar !== null) {
            $pago = $this->ultimoPago($enlace);
            if ($pago === null || $pago->getEstado() !== EstadoPagoEnlace::AUTENTICACION || $pago->getEstadoPasarela() === []) {
                throw new VentaRechazada("Este pago ya no está en curso. Intente pagar de nuevo.", "pago_no_en_curso", 409);
            }
            if ($pago->getUltimos4() !== $tarjeta->ultimos4() || $pago->getMarca() !== $tarjeta->marcaTarjeta()) {
                throw new VentaRechazada("La tarjeta no coincide con la del pago en curso.", "pago_tarjeta", 409);
            }
            $estado = $pago->getEstadoPasarela();
            // Cada paso se usa una sola vez (un doble envío no cobra dos veces).
            $tomado = $this->em->createQuery("UPDATE App\\Entity\\PagoEnlace p SET p.estadoPasarela = NULL WHERE p.id = :id AND p.estadoPasarela IS NOT NULL")
                ->setParameter("id", $pago->getId())
                ->execute();
            if ($tomado !== 1) {
                throw new VentaRechazada("Este pago ya se está procesando.", "pago_en_proceso", 409);
            }

            return $this->cobrar($pago, $this->solicitud($pago, $tarjeta, $direccion, $urlRetorno, $navegador), new Continuacion($estado, $continuar));
        }

        $this->exigirVigente($enlace);
        if ($solicitud->monto->greaterThan($this->maximo($enlace))) {
            throw new VentaRechazada(
                "La factura de este enlace es a consumidor final (CF): la SAT no deja facturar a CF desde Q 2,500.00. Pague menos de esa cantidad o pida un enlace con su NIT.",
                "requiere_nit",
            );
        }
        $pago = new PagoEnlace(
            $enlace,
            $solicitud->monto,
            $solicitud->concepto,
            $solicitud->nombre,
            $solicitud->apellido,
            $solicitud->correo,
            $solicitud->telefono,
            $tarjeta->marcaTarjeta(),
            $tarjeta->ultimos4(),
        );
        $this->em->persist($pago);
        $this->em->flush();

        return $this->cobrar($pago, $this->solicitud($pago, $tarjeta, $direccion, $urlRetorno, $navegador));
    }

    /** Lo más que se puede pagar: con factura a CF, menos de Q 2,500.00 (regla de la SAT). */
    public function maximo(EnlaceCobro $enlace): Money
    {
        $maximo = Money::GTQ(SolicitudCobro::MAXIMO);
        if (!$enlace->isFacturar()) {
            return $maximo;
        }
        try {
            $this->reglas->exigirReceptorFacturable($enlace->getReceptorNit(), $maximo);
        } catch (VentaRechazada) {
            return Money::GTQ(Facturador::TOPE_CONSUMIDOR_FINAL - 1);
        }

        return $maximo;
    }

    public function ultimoPago(EnlaceCobro $enlace): ?PagoEnlace
    {
        return $this->em->getRepository(PagoEnlace::class)->findOneBy(["enlace" => $enlace], ["id" => "DESC"]);
    }

    /** @throws VentaRechazada si ya se pagó, se anuló o venció */
    private function exigirVigente(EnlaceCobro $enlace): void
    {
        match ($enlace->estado($this->reloj->now())) {
            EnlaceCobro::ESTADO_PAGADO => throw new VentaRechazada("Este enlace ya se pagó.", "enlace_pagado", 409),
            EnlaceCobro::ESTADO_ANULADO => throw new VentaRechazada("Este enlace se anuló. Pida otro a quien se lo envió.", "enlace_anulado", 410),
            EnlaceCobro::ESTADO_VENCIDO => throw new VentaRechazada("Este enlace venció. Pida otro a quien se lo envió.", "enlace_vencido", 410),
            default => null,
        };
    }

    private function solicitud(PagoEnlace $pago, Tarjeta $tarjeta, DireccionFacturacion $direccion, string $urlRetorno, Navegador $navegador): SolicitudPago
    {
        return new SolicitudPago(
            referencia: $pago->getEnlace()->getToken()->toRfc4122(),
            empresaId: (int) $pago->getEnlace()->getEmpresa()->getId(),
            monto: $pago->getMonto(),
            tarjeta: $tarjeta,
            direccion: $direccion,
            nombre: $pago->getNombre(),
            apellido: $pago->getApellido(),
            correo: $pago->getCorreo(),
            telefono: $pago->getTelefono(),
            descripcion: $pago->getConcepto(),
            urlRetorno: $urlRetorno,
            navegador: $navegador,
        );
    }

    /** @return array<string, mixed> */
    private function cobrar(PagoEnlace $pago, SolicitudPago $solicitud, ?Continuacion $continuacion = null): array
    {
        try {
            $resultado = $this->pasarela->cobrar($solicitud, $continuacion);
        } catch (PagoIncierto $e) {
            $pago->registrar(EstadoPagoEnlace::RECHAZADO, mensaje: "Sin respuesta del banco al cobrar: revisar si se cobró. " . $e->getMessage());
            $this->em->flush();
            throw new VentaRechazada(
                "No recibimos la respuesta de su banco. Antes de intentar de nuevo, revise si su tarjeta tiene el cargo: si lo tiene, comuníquese con nosotros y se lo devolveremos.",
                "pago_incierto",
                502,
            );
        } catch (\Throwable $e) {
            $this->logger->error("Pasarela sin respuesta para el enlace de cobro {id}: {error}", ["id" => $pago->getEnlace()->getId(), "error" => $e->getMessage(), "exception" => $e]);
            $pago->registrar(EstadoPagoEnlace::RECHAZADO, mensaje: "Sin respuesta de la pasarela: " . $e->getMessage());
            $this->em->flush();
            throw new VentaRechazada("No fue posible comunicarse con el banco. No se realizó ningún cobro; intente de nuevo.", "pasarela", 502);
        }

        switch ($resultado->estado) {
            case ResultadoPago::DISPOSITIVO:
            case ResultadoPago::AUTENTICACION:
                $pago->esperarNavegador($resultado->referenciaPasarela, $resultado->estadoPasarela);
                $this->em->flush();

                return $resultado->paraNavegador();

            case ResultadoPago::APROBADO:
                $pago->registrar(EstadoPagoEnlace::APROBADO, $resultado->referenciaPasarela, $resultado->autorizacion);
                $this->em->flush();

                return ["estado" => "completado", "pago" => $this->completar($pago)];

            default:
                $pago->registrar(EstadoPagoEnlace::RECHAZADO, $resultado->referenciaPasarela, mensaje: $resultado->mensaje);
                $this->em->flush();
                throw new VentaRechazada($resultado->mensaje ?? "El banco rechazó el pago.", "pago_rechazado", 402);
        }
    }

    /**
     * Cobrado: el enlace queda pagado con este intento (con el enlace
     * bloqueado) y se factura. Si otro intento ya lo había pagado, este se
     * devuelve.
     *
     * @return array<string, mixed>
     */
    private function completar(PagoEnlace $pago): array
    {
        $pagoId = (int) $pago->getId();
        $enlaceId = (int) $pago->getEnlace()->getId();
        $primero = $this->transaccion->ejecutar(function () use ($pagoId, $enlaceId): bool {
            $enlace = $this->em->find(EnlaceCobro::class, $enlaceId, LockMode::PESSIMISTIC_WRITE);
            $this->em->refresh($enlace);
            if ($enlace->getPago() !== null) {
                return false;
            }
            $enlace->pagar($this->em->find(PagoEnlace::class, $pagoId));

            return true;
        });
        $pago = $this->em->find(PagoEnlace::class, $pagoId);
        $enlace = $pago->getEnlace();

        if (!$primero) {
            $this->devolverDuplicado($pago);
        }

        if ($enlace->getEstadoFacturacion() === EstadoFacturacion::PENDIENTE) {
            try {
                $this->facturador->certificarEnlace($enlace);
            } catch (CertificacionFallida $e) {
                $enlace->setErrorFacturacion($e->getMessage());
                $this->logger->warning("Enlace de cobro {id} sin factura (se reintentará): {error}", ["id" => $enlaceId, "error" => $e->getMessage()]);
            } catch (\Throwable $e) {
                $enlace->setErrorFacturacion("Error inesperado del certificador.");
                $this->logger->error("Enlace de cobro {id}: error del certificador: {error}", ["id" => $enlaceId, "error" => $e->getMessage(), "exception" => $e]);
            }
            $this->em->flush();
        }

        return $this->resultado($enlace, $pago);
    }

    /** @throws VentaRechazada siempre (`cobro_duplicado`): dice si el cobro de más se devolvió */
    private function devolverDuplicado(PagoEnlace $pago): never
    {
        try {
            $devolucion = $this->pasarela->reembolsar((string) $pago->getReferenciaPasarela(), $pago->getMonto(), (int) $pago->getEnlace()->getEmpresa()->getId());
            $fallo = $devolucion->aprobada ? null : ($devolucion->mensaje ?? "la pasarela no la aceptó");
        } catch (\Throwable $e) {
            $fallo = $e->getMessage();
        }
        if ($fallo === null) {
            $pago->registrar(EstadoPagoEnlace::REEMBOLSADO, mensaje: "El enlace ya estaba pagado: se devolvió este cobro.");
        } else {
            $this->logger->critical("Enlace de cobro {id}: cobrado dos veces y sin devolución automática ({error}): devolverlo a mano.", ["id" => $pago->getEnlace()->getId(), "error" => $fallo]);
            $pago->registrar(EstadoPagoEnlace::REEMBOLSO_PENDIENTE, mensaje: "El enlace ya estaba pagado; devolución automática fallida: {$fallo}");
        }
        $this->em->flush();

        throw new VentaRechazada(
            $fallo === null
                ? "Este enlace ya se había pagado. Se devolvió este cobro a su tarjeta."
                : "Este enlace ya se había pagado. Le devolveremos este cobro; si no lo ve en unos días, comuníquese con nosotros.",
            "cobro_duplicado",
            409,
        );
    }

    /** @return array<string, mixed> */
    private function resultado(EnlaceCobro $enlace, PagoEnlace $pago): array
    {
        $factura = $enlace->getFactura();

        return [
            "monto" => DatosBoleto::importe($pago->getMonto()),
            "concepto" => $pago->getConcepto(),
            "autorizacion" => $pago->getAutorizacion(),
            "tarjeta" => sprintf("%s ****%s", ucfirst($pago->getMarca()), $pago->getUltimos4()),
            "fecha" => $pago->getActualizado()->format(\DATE_ATOM),
            "factura" => $factura !== null
                ? ["serie" => $factura->getSerie(), "numero" => $factura->getDte(), "pdf" => $factura->getUrlPdf()]
                : null,
            "facturaPendiente" => $enlace->getEstadoFacturacion() === EstadoFacturacion::PENDIENTE,
        ];
    }
}
