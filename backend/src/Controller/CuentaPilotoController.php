<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Administracion\AccesoRechazado;
use App\Piloto\CuentasPiloto;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Exception\JsonException;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

/**
 * La cuenta de un piloto para su app (ADR-085): ver si tiene y crearla.
 * Errores como `{ error, codigo }`.
 */
#[AsController]
#[Route('/api/pilotos/{id<\d+>}/cuenta', name: 'api_piloto_cuenta_')]
final class CuentaPilotoController extends AbstractController
{
    public function __construct(private readonly CuentasPiloto $cuentas) {}

    #[Route('', name: 'ver', methods: ['GET'])]
    public function ver(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted('piloto.ver');

        return $this->responder(function () use ($id) {
            $usuario = $this->cuentas->de($id);

            return ['cuenta' => $usuario === null ? null : ['id' => (int) $usuario->getId(), 'username' => $usuario->getUsername(), 'activo' => $usuario->isActivo()]];
        });
    }

    /** Cuerpo `{ username, password }`. */
    #[Route('', name: 'crear', methods: ['POST'])]
    public function crear(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted('piloto.editar');
        try {
            $datos = $request->toArray();
        } catch (JsonException) {
            return $this->json(['error' => 'El cuerpo no es JSON válido.', 'codigo' => 'json_invalido'], Response::HTTP_BAD_REQUEST);
        }

        return $this->responder(
            fn() => $this->cuentas->crear($id, (string) ($datos['username'] ?? ''), (string) ($datos['password'] ?? '')),
            Response::HTTP_CREATED,
        );
    }

    private function responder(callable $accion, int $estado = Response::HTTP_OK): JsonResponse
    {
        try {
            return $this->json($accion(), $estado);
        } catch (AccesoRechazado $e) {
            return $this->json($e->toArray(), $e->estadoHttp);
        }
    }
}
