<?php

declare(strict_types=1);

namespace App\Consola;

use App\Acceso\Capacidad;
use App\Programador\ColasMensajes;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

/** `GET /api/sistema`: aplicación, base de datos, migraciones y colas (`config.editar`). */
#[AsController]
final class SistemaController extends AbstractController
{
    public function __construct(
        private readonly InformacionSistema $informacion,
        private readonly ColasMensajes $colas,
    ) {}

    #[Route("/api/sistema", name: "api_sistema", methods: ["GET"])]
    public function __invoke(): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);

        return $this->json([...$this->informacion->resumen(), "colas" => $this->colas->resumen()]);
    }
}
