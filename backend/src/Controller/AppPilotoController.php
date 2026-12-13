<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Administracion\AccesoRechazado;
use App\Entity\Usuario;
use App\Piloto\AppPiloto;
use App\Piloto\ReportesPiloto;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\Exception\JsonException;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

/**
 * La app del piloto y su gestión (ADR-085). Errores como `{ error, codigo }`.
 */
#[AsController]
#[Route('/api/piloto', name: 'api_app_piloto_')]
final class AppPilotoController extends AbstractController
{
    public function __construct(
        private readonly AppPiloto $app,
        private readonly ReportesPiloto $reportes,
    ) {}

    /** `?desde=AAAA-MM-DD&hasta=AAAA-MM-DD`: el calendario del piloto con sesión. */
    #[Route('/salidas', name: 'salidas', methods: ['GET'])]
    public function salidas(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted('piloto.app');
        $yo = $this->getUser();
        if (!$yo instanceof Usuario) {
            throw $this->createAccessDeniedException();
        }

        return $this->responder(fn() => ['salidas' => $this->app->salidas($yo, (string) $request->query->get('desde', ''), (string) $request->query->get('hasta', ''))]);
    }

    /** Para «Reportar afectación»: el bus del piloto con sesión (null si no tiene) y las partes del bus. */
    #[Route('/afectaciones/para-reportar', name: 'afectaciones_para_reportar', methods: ['GET'])]
    public function paraReportar(): JsonResponse
    {
        $this->denyAccessUnlessGranted('piloto.app');
        $bus = $this->reportes->busDe($this->yo());

        return $this->json([
            'bus' => $bus === null ? null : ['id' => (int) $bus->getId(), 'codigo' => $bus->getCodigo(), 'matricula' => $bus->getMatricula()],
            'partes' => ReportesPiloto::PARTES,
        ]);
    }

    /** `{ tipo: bus|externa|pasajeros, partes?, descripcion?, urgencia: normal|grave|urgente }` → `{ id }`. */
    #[Route('/afectaciones', name: 'afectaciones_reportar', methods: ['POST'])]
    public function reportar(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted('piloto.app');
        try {
            $datos = $request->toArray();
        } catch (JsonException) {
            return $this->json(['error' => 'El cuerpo no es JSON válido.', 'codigo' => 'json_invalido'], Response::HTTP_BAD_REQUEST);
        }
        $a = $this->reportes->reportar($this->yo(), $datos);

        return $this->json(['id' => (int) $a->getId()], Response::HTTP_CREATED);
    }

    /** Las empresas con pilotos que el usuario ve o atiende. */
    #[Route('/gestion', name: 'gestion', methods: ['GET'])]
    public function gestion(): JsonResponse
    {
        return $this->responder(fn() => ['empresas' => $this->app->gestion()]);
    }

    /** Cuerpo `{ empresa, usuarios: list<int>|null, texto }` (usuarios null = todos). */
    #[Route('/avisos', name: 'avisar', methods: ['POST'])]
    public function avisar(Request $request): JsonResponse
    {
        $yo = $this->getUser();
        if (!$yo instanceof Usuario) {
            throw $this->createAccessDeniedException();
        }
        try {
            $datos = $request->toArray();
        } catch (JsonException) {
            return $this->json(['error' => 'El cuerpo no es JSON válido.', 'codigo' => 'json_invalido'], Response::HTTP_BAD_REQUEST);
        }
        $usuarios = $datos['usuarios'] ?? null;

        return $this->responder(
            fn() => ['enviados' => $this->app->avisar($yo, (int) ($datos['empresa'] ?? 0), is_array($usuarios) ? array_values($usuarios) : null, (string) ($datos['texto'] ?? ''))],
            Response::HTTP_CREATED,
        );
    }

    private function yo(): Usuario
    {
        $yo = $this->getUser();
        if (!$yo instanceof Usuario) {
            throw $this->createAccessDeniedException();
        }

        return $yo;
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
