<?php

declare(strict_types=1);

namespace App\Controller;

use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Pago\DireccionFacturacion;
use App\Venta\Pago\Enlace\CobroPorEnlace;
use App\Venta\Pago\Enlace\SolicitudCobro;
use App\Venta\Pago\Navegador;
use App\Venta\Pago\PasarelaPago;
use App\Venta\Pago\Tarjeta;
use Psr\Clock\ClockInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\RateLimiter\RateLimiterFactoryInterface;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;
use Symfony\Component\Uid\Uuid;

/**
 * Pago de un enlace de cobro desde la página (ADR-077), sin sesión: el
 * enlace se identifica por su token. Mismos límites por IP que el pago de
 * la página; el desafío 3-D Secure vuelve por `/api/publico/pagos/retorno`.
 */
#[AsController]
#[Route("/api/publico/cobros", name: "api_publico_cobro_")]
final class CobroPublicoController extends AbstractController
{
    public function __construct(
        private readonly CobroPorEnlace $cobros,
        private readonly PasarelaPago $pasarela,
        private readonly ClockInterface $reloj,
        private readonly RateLimiterFactoryInterface $publicoLimiter,
        private readonly RateLimiterFactoryInterface $publicoPagoLimiter,
    ) {}

    /** `{ empresa, estado, expira, factura: { nit, nombre } | null, maximo, pago }` (ver `CobroPorEnlace::consultar`). */
    #[Route("/{token}", name: "ver", methods: ["GET"])]
    public function ver(string $token, Request $request): JsonResponse
    {
        return $this->limitado($request, fn() => $this->cobros->consultar($this->token($token)));
    }

    /**
     * `{ cobro: { monto, concepto, nombre, apellido, correo, telefono }, tarjeta, facturacion, navegador, continuar? }`
     * → `{ estado: "completado", pago }` o el paso del navegador, como el pago de un carrito.
     * Rechazos: 402 con el motivo del banco.
     */
    #[Route("/{token}/pago", name: "pagar", methods: ["POST"])]
    public function pagar(string $token, Request $request): JsonResponse
    {
        return $this->limitado($request, function () use ($token, $request) {
            $uuid = $this->token($token);
            $datos = $request->toArray();
            $solicitud = SolicitudCobro::desdeArray((array) ($datos["cobro"] ?? []));
            $tarjeta = Tarjeta::desdeArray((array) ($datos["tarjeta"] ?? []), $this->reloj->now());
            $direccion = DireccionFacturacion::desdeArray((array) ($datos["facturacion"] ?? []));
            $navegador = Navegador::de(
                $request->getClientIp(),
                $request->headers->get("User-Agent"),
                $request->headers->get("Accept"),
                $request->headers->get("Accept-Language"),
                (array) ($datos["navegador"] ?? []),
            );
            $continuar = isset($datos["continuar"]) ? PublicoController::camposNavegador((array) $datos["continuar"]) : null;
            $retorno = $this->generateUrl("api_publico_pago_retorno", [], UrlGeneratorInterface::ABSOLUTE_URL);

            return $this->cobros->pagar($uuid, $solicitud, $tarjeta, $direccion, $retorno, $navegador, $continuar);
        }, $this->publicoPagoLimiter);
    }

    /** Script de huella del dispositivo que pide el antifraude del banco (o `{ script: null }`). */
    #[Route("/{token}/huella", name: "huella", methods: ["GET"])]
    public function huella(string $token, Request $request): JsonResponse
    {
        return $this->limitado($request, function () use ($token) {
            $uuid = $this->token($token);
            $empresa = $this->cobros->empresaDe($uuid);
            try {
                $huella = $empresa !== null ? $this->pasarela->huella($empresa, $uuid->toRfc4122()) : null;
            } catch (\RuntimeException) {
                $huella = null;
            }

            return ["script" => $huella["script"] ?? null];
        });
    }

    private function token(string $valor): Uuid
    {
        return Uuid::isValid($valor)
            ? Uuid::fromString($valor)
            : throw new VentaRechazada("Este enlace de cobro no existe. Revise que lo copió completo.", "no_encontrado", 404);
    }

    private function limitado(Request $request, callable $operacion, ?RateLimiterFactoryInterface $limitador = null): JsonResponse
    {
        $limite = ($limitador ?? $this->publicoLimiter)->create((string) $request->getClientIp())->consume();
        if (!$limite->isAccepted()) {
            return $this->json(
                ["error" => "Demasiadas solicitudes. Espere un momento e intente de nuevo.", "codigo" => "limite"],
                Response::HTTP_TOO_MANY_REQUESTS,
                ["Retry-After" => max(1, $limite->getRetryAfter()->getTimestamp() - time())],
            );
        }

        return $this->json($operacion());
    }
}
