<?php

declare(strict_types=1);

namespace App\Controller;

use App\Agencia\AppAgencia;
use App\Agencia\AppAgenciaRechazada;
use App\Entity\Usuario;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Exception\JsonException;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Lo propio de la app de agencias (ADR-086); la venta en sí sigue en
 * `/api/venta/*`. Todo exige `venta.vender` y un usuario de agencia.
 * Errores como `{ error, codigo }`.
 */
#[AsController]
#[Route('/api/agencia-app', name: 'api_agencia_app_')]
final class AppAgenciaController extends AbstractController
{
    private const VENDER = 'venta.vender';

    public function __construct(private readonly AppAgencia $app) {}

    /** Las rutas activas y las que eligió la agencia (`elegidas` vacío: aún no eligió). */
    #[Route('/rutas', name: 'rutas', methods: ['GET'])]
    public function rutas(#[CurrentUser] Usuario $yo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VENDER);

        return $this->responder(fn() => $this->app->rutas($yo));
    }

    /** Cuerpo `{ rutas: list<int> }`: las rutas en que vende la agencia (todas a la vez). */
    #[Route('/rutas', name: 'rutas_elegir', methods: ['PUT'])]
    public function elegirRutas(Request $request, #[CurrentUser] Usuario $yo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VENDER);

        return $this->responder(fn() => ['elegidas' => $this->app->elegirRutas($yo, $this->cuerpo($request)['rutas'] ?? null)]);
    }

    /** `?fecha=AAAA-MM-DD` (hoy por defecto) `&ruta={id}&usuario={id}`: las ventas de la agencia ese día. */
    #[Route('/ventas', name: 'ventas', methods: ['GET'])]
    public function ventas(Request $request, #[CurrentUser] Usuario $yo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VENDER);

        return $this->responder(fn() => $this->app->ventas(
            $yo,
            (string) $request->query->get('fecha', ''),
            $request->query->getInt('ruta') ?: null,
            $request->query->getInt('usuario') ?: null,
        ));
    }

    /**
     * Cuerpo `{ correo, otras? }`: manda el boleto de esa venta de la agencia a
     * ese correo; `otras`, ventas que van en el mismo correo (el regreso). 202.
     */
    #[Route('/ventas/{id<\d+>}/correo', name: 'venta_correo', methods: ['POST'])]
    public function correo(int $id, Request $request, #[CurrentUser] Usuario $yo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VENDER);

        return $this->responder(function () use ($id, $request, $yo) {
            $cuerpo = $this->cuerpo($request);

            return ['correo' => $this->app->enviar($yo, $id, $cuerpo['correo'] ?? null, $cuerpo['otras'] ?? [])];
        }, Response::HTTP_ACCEPTED);
    }

    /** @return array<string, mixed> */
    private function cuerpo(Request $request): array
    {
        try {
            return $request->toArray();
        } catch (JsonException) {
            throw new AppAgenciaRechazada('El cuerpo no es JSON válido.', 'json_invalido');
        }
    }

    private function responder(callable $accion, int $estado = Response::HTTP_OK): JsonResponse
    {
        try {
            return $this->json($accion(), $estado);
        } catch (AppAgenciaRechazada $e) {
            return $this->json(['error' => $e->getMessage(), 'codigo' => $e->codigo], $e->estado);
        }
    }
}
