<?php

declare(strict_types=1);

namespace App\Sincronizacion;

use App\Acceso\Capacidad;
use App\Programador\EjecucionManual;
use App\Programador\Tarea;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

/**
 * La sincronización desde la administración (ADR-042, ADR-081). El
 * interruptor sigue en `PUT /api/sincronizacion` (`config.editar`).
 *
 * - Ver (`config.editar`): estado completo, lo del legado y los pendientes.
 * - Actuar (`sistema.comandos`): correr un ciclo o un barrido ya (como
 *   tareas, con su cerrojo), reintentar o descartar pendientes y qué hace el
 *   legado si FDN no responde. Los comandos largos van por `/api/consola`.
 */
#[AsController]
#[Route("/api/sincronizacion/administracion", name: "api_sincronizacion_administracion_")]
final class AdministracionSincronizacionController extends AbstractController
{
    public function __construct(
        private readonly AdministracionSincronizacion $administracion,
        private readonly EjecucionManual $ejecucion,
    ) {}

    #[Route("", name: "estado", methods: ["GET"])]
    public function estado(): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);

        return $this->json($this->administracion->estado());
    }

    #[Route("/legado", name: "legado", methods: ["GET"])]
    public function legado(): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);

        return $this->json($this->administracion->legado());
    }

    #[Route("/pendientes", name: "pendientes", methods: ["GET"])]
    public function pendientes(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);

        return $this->json(["pendientes" => $this->administracion->pendientes($request->query->getBoolean("conError"), $request->query->getInt("limite", 200))]);
    }

    /** `{ids?: [..]}`: sin `ids`, todos. */
    #[Route("/pendientes/reintentar", name: "reintentar", methods: ["POST"])]
    public function reintentar(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::SISTEMA_COMANDOS->value);
        $ids = $request->toArray()["ids"] ?? null;

        return $this->json(["reintentados" => $this->administracion->reintentar(is_array($ids) ? array_map("intval", $ids) : null)]);
    }

    /** `{ids: [..]}` */
    #[Route("/pendientes/descartar", name: "descartar", methods: ["POST"])]
    public function descartar(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::SISTEMA_COMANDOS->value);
        $ids = $request->toArray()["ids"] ?? null;
        if (!is_array($ids) || $ids === []) {
            return $this->json(["error" => "Indique los `ids` a descartar.", "codigo" => "datos_invalidos"], 422);
        }

        return $this->json(["descartados" => $this->administracion->descartar(array_map("intval", $ids), $this->getUser()?->getUserIdentifier() ?? "?")]);
    }

    /** `{accion: "ciclo" | "barrido"}`: la tarea a la cola ya. */
    #[Route("/correr", name: "correr", methods: ["POST"])]
    public function correr(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::SISTEMA_COMANDOS->value);
        $tarea = match ($request->toArray()["accion"] ?? null) {
            "ciclo" => Tarea::SINCRONIZAR_LEGADO,
            "barrido" => Tarea::BARRER_SALIDAS_LEGADO,
            default => null,
        };
        if ($tarea === null) {
            return $this->json(["error" => "La acción es «ciclo» o «barrido».", "codigo" => "accion_invalida"], 422);
        }
        $this->ejecucion->encolar($tarea, $this->getUser()?->getUserIdentifier() ?? "?");

        return $this->json(["encolada" => $tarea->value], 202);
    }

    /** `{modo: "permitir" | "bloquear"}`: lo escribe en `sync_config` del legado. */
    #[Route("/si-falla", name: "si_falla", methods: ["PUT"])]
    public function siFalla(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::SISTEMA_COMANDOS->value);
        $modo = $request->toArray()["modo"] ?? null;
        if (!in_array($modo, ["permitir", "bloquear"], true)) {
            return $this->json(["error" => "El modo es «permitir» o «bloquear».", "codigo" => "modo_invalido"], 422);
        }
        try {
            $this->administracion->siFalla($modo);
        } catch (\Throwable $e) {
            return $this->json(["error" => "El legado no aceptó el cambio: " . $e->getMessage(), "codigo" => "legado_no_responde"], 503);
        }

        return $this->json($this->administracion->legado());
    }
}
