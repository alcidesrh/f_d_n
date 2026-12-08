<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Capacidad;
use App\Programador\AjusteTarea;
use App\Programador\AjustesTareas;
use App\Programador\ColasMensajes;
use App\Programador\EjecucionManual;
use App\Programador\EstadoDeTarea;
use App\Programador\ParametroTarea;
use App\Programador\RegistroTareas;
use App\Programador\Tarea;
use Psr\Clock\ClockInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

/**
 * El programador de tareas desde la administración (ADR-044, ADR-081): el
 * latido y el plan de cada tarea, ejecutar ahora, detener (pausa y quita de
 * la cola lo que espera), pausar o reanudar, cambiar frecuencia, hora,
 * tolerancia y parámetros, el historial de corridas y las colas de Messenger
 * (fallidos: reintentar o descartar). Todo pide `config.editar`.
 */
#[AsController]
#[Route("/api/programador", name: "api_programador_")]
final class ProgramadorController extends AbstractController
{
    private const ADMINISTRAR = Capacidad::CONFIG_EDITAR->value;

    public function __construct(
        private readonly RegistroTareas $registro,
        private readonly AjustesTareas $ajustes,
        private readonly EjecucionManual $ejecucion,
        private readonly ColasMensajes $colas,
        private readonly ClockInterface $reloj,
    ) {}

    /** `{ tareas: [...], colas: [...], fallidos, horaReportes, programadorDesde }` */
    #[Route("/tareas", name: "tareas", methods: ["GET"])]
    public function tareas(): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $ahora = $this->ahora();
        $esperando = $this->colas->esperandoPorTarea();

        return $this->json([
            "tareas" => array_map(fn(EstadoDeTarea $e) => $this->tarea($e, $ahora, $esperando[$e->tarea->value] ?? 0), $this->registro->todas()),
            "colas" => $this->colas->resumen(),
            "fallidos" => $this->registro->fallidos(),
            "horaReportes" => $this->ajustes->horaReportes(),
            "historialDias" => RegistroTareas::HISTORIAL_DIAS,
        ]);
    }

    /** La pone en la cola ya; corre aunque esté pausada. El worker la corre con su cerrojo (si ya corre, se omite). */
    #[Route("/tareas/{codigo}/ejecutar", name: "ejecutar", methods: ["POST"], requirements: ["codigo" => "[a-z_]+"])]
    public function ejecutar(string $codigo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $tarea = $this->tareaDe($codigo);
        if ($tarea instanceof JsonResponse) {
            return $tarea;
        }
        $this->ejecucion->encolar($tarea, $this->quien());

        return $this->json(["encolada" => $tarea->value], 202);
    }

    /**
     * Cambia el plan: `{activa?, frecuencia?, hora?, tolerancia?, parametros?}`.
     * Null o '' vuelve a lo del catálogo; lo que no llega se conserva. El
     * programador rehace su horario en unos segundos.
     */
    #[Route("/tareas/{codigo}", name: "ajustar", methods: ["PUT"], requirements: ["codigo" => "[a-z_]+"])]
    public function ajustar(string $codigo, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $tarea = $this->tareaDe($codigo);
        if ($tarea instanceof JsonResponse) {
            return $tarea;
        }
        $ajuste = AjusteTarea::validar($tarea, $request->toArray(), $this->ajustes->ajuste($tarea), $this->ajustes->horaReportes());
        $this->ajustes->guardar($tarea, $ajuste, $this->quien());

        return $this->json($this->tareaActual($tarea));
    }

    /** Todo como en el catálogo (también la reanuda). */
    #[Route("/tareas/{codigo}/ajustes", name: "restablecer", methods: ["DELETE"], requirements: ["codigo" => "[a-z_]+"])]
    public function restablecer(string $codigo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $tarea = $this->tareaDe($codigo);
        if ($tarea instanceof JsonResponse) {
            return $tarea;
        }
        $this->ajustes->restablecer($tarea);

        return $this->json($this->tareaActual($tarea));
    }

    /**
     * Detener: la pausa y quita de la cola lo que espera de ella. La corrida
     * que ya está en marcha termina sola (el worker no se interrumpe a medias).
     */
    #[Route("/tareas/{codigo}/detener", name: "detener", methods: ["POST"], requirements: ["codigo" => "[a-z_]+"])]
    public function detener(string $codigo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $tarea = $this->tareaDe($codigo);
        if ($tarea instanceof JsonResponse) {
            return $tarea;
        }
        $ajuste = AjusteTarea::validar($tarea, ["activa" => false], $this->ajustes->ajuste($tarea), $this->ajustes->horaReportes());
        $this->ajustes->guardar($tarea, $ajuste, $this->quien());
        $quitados = $this->colas->quitarDeLaCola($tarea);

        return $this->json([...$this->tareaActual($tarea), "quitadosDeLaCola" => $quitados]);
    }

    /** Solo vacía la cola de la tarea (sin pausarla). */
    #[Route("/tareas/{codigo}/cola", name: "vaciar_cola", methods: ["DELETE"], requirements: ["codigo" => "[a-z_]+"])]
    public function vaciarCola(string $codigo): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $tarea = $this->tareaDe($codigo);
        if ($tarea instanceof JsonResponse) {
            return $tarea;
        }

        return $this->json(["quitadosDeLaCola" => $this->colas->quitarDeLaCola($tarea)]);
    }

    #[Route("/tareas/{codigo}/historial", name: "historial", methods: ["GET"], requirements: ["codigo" => "[a-z_]+"])]
    public function historial(string $codigo, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $tarea = $this->tareaDe($codigo);
        if ($tarea instanceof JsonResponse) {
            return $tarea;
        }

        return $this->json(["corridas" => $this->registro->historial($tarea, $request->query->getInt("limite", 50))]);
    }

    /** `{ colas, fallidos: [...] }` */
    #[Route("/colas", name: "colas", methods: ["GET"])]
    public function colas(): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);

        return $this->json(["colas" => $this->colas->resumen(), "fallidos" => $this->colas->listarFallidos()]);
    }

    #[Route("/fallidos/{id}/reintentar", name: "fallido_reintentar", methods: ["POST"], requirements: ["id" => "\\d+"])]
    public function reintentarFallido(string $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);

        return $this->colas->reintentar($id)
            ? $this->json(["ok" => true])
            : $this->json(["error" => "Ese mensaje ya no está entre los fallidos.", "codigo" => "fallido_inexistente"], 404);
    }

    #[Route("/fallidos/{id}", name: "fallido_descartar", methods: ["DELETE"], requirements: ["id" => "\\d+"])]
    public function descartarFallido(string $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);

        return $this->colas->descartar($id)
            ? $this->json(["ok" => true])
            : $this->json(["error" => "Ese mensaje ya no está entre los fallidos.", "codigo" => "fallido_inexistente"], 404);
    }

    /** `{accion: "reintentar" | "descartar"}` sobre todos los fallidos. */
    #[Route("/fallidos", name: "fallidos_todos", methods: ["POST"])]
    public function todosLosFallidos(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ADMINISTRAR);
        $accion = $request->toArray()["accion"] ?? null;
        if (!in_array($accion, ["reintentar", "descartar"], true)) {
            return $this->json(["error" => "La acción es «reintentar» o «descartar».", "codigo" => "accion_invalida"], 422);
        }

        return $this->json(["procesados" => $this->colas->todosLosFallidos($accion === "reintentar")]);
    }

    /** @return array<string, mixed> */
    private function tarea(EstadoDeTarea $e, \DateTimeImmutable $ahora, int $esperando): array
    {
        $plan = $this->ajustes->plan($e->tarea);
        $catalogo = \App\Programador\PlanTarea::de($e->tarea, $this->ajustes->horaReportes());

        return [
            ...$e->toArray($ahora),
            "cuando" => $plan->cuando(),
            "plan" => [
                "activa" => $plan->activa,
                "frecuencia" => $plan->frecuencia,
                "hora" => $plan->hora,
                "tolerancia" => $plan->tolerancia,
                "parametros" => $plan->parametros,
                "proxima" => $plan->proxima($ahora)?->format(DATE_ATOM),
            ],
            "catalogo" => [
                "frecuencia" => $catalogo->frecuencia,
                "hora" => $catalogo->hora,
                "tolerancia" => $catalogo->tolerancia,
                "cuando" => $catalogo->cuando(),
            ],
            "ajuste" => $plan->ajuste === null ? null : [
                "frecuencia" => $plan->ajuste->frecuencia,
                "hora" => $plan->ajuste->hora,
                "tolerancia" => $plan->ajuste->tolerancia,
                "parametros" => $plan->ajuste->parametros,
                "activa" => $plan->ajuste->activa,
                "cambiadoEn" => $plan->ajuste->cambiadoEn,
                "cambiadoPor" => $plan->ajuste->cambiadoPor,
            ],
            "parametros" => array_map(static fn(ParametroTarea $p) => $p->toArray(), $e->tarea->parametros()),
            "cola" => $e->tarea === Tarea::REPORTES_DIARIOS || $e->tarea === Tarea::HORIZONTE_SALIDAS ? "tareas → pesadas" : Tarea::COLA_TAREAS,
            "esperando" => $esperando,
        ];
    }

    /** @return array<string, mixed> */
    private function tareaActual(Tarea $tarea): array
    {
        $ahora = $this->ahora();
        foreach ($this->registro->todas() as $e) {
            if ($e->tarea === $tarea) {
                return $this->tarea($e, $ahora, $this->colas->esperandoPorTarea()[$tarea->value] ?? 0);
            }
        }

        throw new \LogicException("La tarea {$tarea->value} no está en el registro.");
    }

    private function tareaDe(string $codigo): Tarea|JsonResponse
    {
        return Tarea::tryFrom($codigo) ?? $this->json(["error" => "No existe esa tarea.", "codigo" => "tarea_inexistente"], 404);
    }

    private function quien(): string
    {
        return $this->getUser()?->getUserIdentifier() ?? "?";
    }

    private function ahora(): \DateTimeImmutable
    {
        return \DateTimeImmutable::createFromInterface($this->reloj->now());
    }
}
