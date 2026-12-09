<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Autorizacion;
use App\Acceso\Capacidad;
use App\Acceso\FiltroAlcance;
use App\Acceso\Ubicador;
use App\Croquis\Moldes;
use App\Entity\Bus;
use App\Entity\Empresa;
use App\Entity\Ruta;
use App\Entity\Usuario;
use App\Entity\Salida;
use App\Mantenimiento\EstadoFlota;
use App\Mantenimiento\ReglasMantenimiento;
use App\Salida\ConsultaSalidas;
use App\Salida\DetalleSalida;
use App\Salida\Esquemas;
use App\Salida\FiltroSalidas;
use App\Salida\GestionSalidas;
use App\Salida\Manifiesto\ManifiestoPdf;
use App\Salida\Manifiesto\ManifiestoSalida;
use App\Salida\Programacion\Programacion;
use App\Salida\ProgramadorSalidas;
use App\Salida\SalidaRechazada;
use App\Salida\VistaSalida;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Gestión logística de salidas (ADR-024): listado, programador (con esquemas
 * guardados) y editar/anular/eliminar con propagación a las idénticas
 * futuras. Bajo `/api/gestion-salidas` para no chocar con el recurso
 * `Salida` de API Platform. Las respuestas de error son `{ error, codigo }`.
 * Cada capacidad rige sobre la empresa de la salida (ADR-039).
 */
#[AsController]
#[Route("/api/gestion-salidas", name: "api_gestion_salidas_")]
final class SalidaController extends AbstractController
{
    public const VER = "salida.ver";
    public const CREAR = "salida.crear";
    public const EDITAR = "salida.editar";
    public const ANULAR = "salida.cancelar";
    public const ELIMINAR = "salida.eliminar";
    public const MAX_DIAS_CALENDARIO = 62;
    /** Lo que puede mostrar el calendario: «seleccionar todas» cabe en una sola petición. */
    public const MAX_ELIMINAR = ConsultaSalidas::MAX_CALENDARIO;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly GestionSalidas $gestion,
        private readonly ProgramadorSalidas $programador,
        private readonly Esquemas $esquemas,
        private readonly Autorizacion $autorizacion,
        private readonly EstadoFlota $mantenimiento,
    ) {}

    /** Ver `FiltroSalidas::desdeQuery` para los parámetros. */
    #[Route("", name: "listar", methods: ["GET"])]
    public function listar(Request $request, ConsultaSalidas $consulta): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);

        return $this->json($consulta->buscar(FiltroSalidas::desdeQuery($request->query->all()), $this->autorizacion->alcance(Capacidad::SALIDA_VER)));
    }

    /**
     * Calendario (días × horas): todas las salidas entre `desde` y `hasta`
     * (AAAA-MM-DD, a lo sumo `MAX_DIAS_CALENDARIO` días) con el resto del
     * filtro del listado (`estado`, `empresa`, `ruta`, `bus`, `origen`,
     * `destino`), sin paginar.
     */
    #[Route("/calendario", name: "calendario", methods: ["GET"])]
    public function calendario(Request $request, ConsultaSalidas $consulta): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);
        $filtro = FiltroSalidas::desdeQuery($request->query->all());
        if ($filtro->desde === null || $filtro->hasta === null || $filtro->hasta < $filtro->desde) {
            return $this->json(["error" => "Indique el rango de días (desde y hasta, AAAA-MM-DD).", "codigo" => "rango"], 400);
        }
        if ($filtro->desde->diff($filtro->hasta)->days >= self::MAX_DIAS_CALENDARIO) {
            return $this->json(["error" => sprintf("El calendario muestra a lo sumo %d días.", self::MAX_DIAS_CALENDARIO), "codigo" => "rango"], 400);
        }

        return $this->json($consulta->calendario($filtro, $this->autorizacion->alcance(Capacidad::SALIDA_VER)) + [
            "desde" => $filtro->desde->format("Y-m-d"),
            "hasta" => $filtro->hasta->format("Y-m-d"),
        ]);
    }

    /**
     * Empresas y buses (de la empresa del usuario) para
     * filtros y formularios, los moldes de croquis y clases de bus de esos
     * buses (para elegir uno compatible) y qué puede hacer el usuario.
     */
    #[Route("/opciones", name: "opciones", methods: ["GET"])]
    public function opciones(#[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);
        $ver = $this->autorizacion->alcance(Capacidad::SALIDA_VER);
        $qb = $this->em->createQueryBuilder()
            ->select("b", "c", "k")
            ->from(Bus::class, "b")
            ->leftJoin("b.croquis", "c")
            ->leftJoin("b.clase", "k")
            ->orderBy("b.codigo", "ASC");
        /** @var list<Bus> $buses */
        $buses = FiltroAlcance::aplicar($qb, $ver, "b.empresa", compartidos: true)->getQuery()->getResult();
        $empresasVisibles = $ver->empresas();
        $vencidos = $this->mantenimiento->vencidos(new \DateTimeImmutable("now", new \DateTimeZone("America/Guatemala")));
        // Filtros del bus al programar (ADR-027): solo los moldes y clases que tiene la flota visible.
        $moldes = [];
        $clases = [];
        foreach ($buses as $b) {
            if (($m = $b->getCroquis()) !== null) {
                $moldes[(int) $m->getId()] ??= Moldes::vista($m) + ["buses" => 0];
                $moldes[(int) $m->getId()]["buses"]++;
            }
            if (($k = $b->getClase()) !== null) {
                $clases[(int) $k->getId()] ??= ["id" => (int) $k->getId(), "nombre" => $k->getNombre()];
            }
        }
        usort($moldes, static fn(array $a, array $b) => [$a["asientos"], $a["plantas"], $a["asientosB"], $a["id"]] <=> [$b["asientos"], $b["plantas"], $b["asientosB"], $b["id"]]);
        usort($clases, static fn(array $a, array $b) => strnatcasecmp($a["nombre"], $b["nombre"]));

        return $this->json([
            "empresas" => array_map(
                static fn(Empresa $e) => ["id" => $e->getId(), "nombre" => $e->getNombreCorto(), "color" => $e->getColor()],
                $this->em->getRepository(Empresa::class)->findBy(["activa" => true] + ($empresasVisibles === null ? [] : ["id" => $empresasVisibles]), ["nombre" => "ASC"]),
            ),
            // Con una sola empresa donde programa, esa; si no, el programador ofrece elegirla para filtrar distribuciones y buses.
            "miEmpresaId" => $this->autorizacion->alcance(Capacidad::SALIDA_CREAR)->empresaUnica() ?? $ver->empresaUnica(),
            // `mantenimiento`: con un plan vencido, el programador advierte al elegirlo; no lo impide (ADR-065).
            "buses" => array_map(static fn(Bus $b) => VistaSalida::bus($b) + ["mantenimiento" => isset($vencidos[(int) $b->getId()]) ? ReglasMantenimiento::VENCIDO : null], $buses),
            "croquis" => $moldes,
            "clases" => $clases,
            "puede" => [
                "crear" => $this->isGranted(self::CREAR),
                "editar" => $this->isGranted(self::EDITAR),
                "anular" => $this->isGranted(self::ANULAR),
                "eliminar" => $this->isGranted(self::ELIMINAR),
            ],
        ]);
    }

    /** Body de `Programacion::desdeArray`. Devuelve qué salidas se crearían y cuáles no (y por qué). */
    #[Route("/programacion/vista-previa", name: "vista_previa", methods: ["POST"])]
    public function vistaPrevia(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::CREAR);

        return $this->responder(fn() => $this->programador->vistaPrevia(Programacion::desdeArray($request->toArray(), new \DateTimeImmutable())));
    }

    /** Como la vista previa, más `guardarComo?: string` (nombre del esquema a guardar). */
    #[Route("/programacion", name: "programar", methods: ["POST"])]
    public function programar(Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::CREAR);
        $datos = $request->toArray();

        return $this->responder(fn() => $this->programador->programar(
            Programacion::desdeArray($datos, new \DateTimeImmutable()),
            isset($datos["guardarComo"]) ? (string) $datos["guardarComo"] : null,
            $this->em->find(Usuario::class, $usuario->getId()),
        ), 201);
    }

    #[Route("/esquemas", name: "esquemas", methods: ["GET"])]
    public function esquemas(): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::CREAR);

        return $this->json(["items" => $this->esquemas->listar()]);
    }

    /** `{ nombre, rutaId, intervaloDias, momentos: [{ hora, busId }] }` */
    #[Route("/esquemas", name: "esquema_crear", methods: ["POST"])]
    public function crearEsquema(Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::CREAR);

        return $this->responder(fn() => $this->esquemas->guardar(null, $request->toArray(), $this->em->find(Usuario::class, $usuario->getId())), 201);
    }

    #[Route("/esquemas/{id<\d+>}", name: "esquema_guardar", methods: ["PUT"])]
    public function guardarEsquema(int $id, Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::CREAR);

        return $this->responder(fn() => $this->esquemas->guardar($id, $request->toArray(), $this->em->find(Usuario::class, $usuario->getId())));
    }

    #[Route("/esquemas/{id<\d+>}", name: "esquema_eliminar", methods: ["DELETE"])]
    public function eliminarEsquema(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::CREAR);

        return $this->responder(function () use ($id) {
            $this->esquemas->eliminar($id);

            return ["id" => $id];
        });
    }

    /** La salida como fila del listado: para ofrecer sus acciones desde otra pantalla (la venta). */
    #[Route("/{id<\d+>}", name: "fila", methods: ["GET"])]
    public function fila(int $id, ConsultaSalidas $consulta): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);

        return $this->responder(fn() => $consulta->fila($this->salida($id, Capacidad::SALIDA_VER)));
    }

    /** Salida con paradas, croquis, estado de cada asiento y resumen de venta ("Ver"). */
    #[Route("/{id<\d+>}/detalle", name: "detalle", methods: ["GET"])]
    public function detalle(int $id, DetalleSalida $detalle): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);

        return $this->responder(fn() => $detalle->de($this->salida($id, Capacidad::SALIDA_VER)));
    }

    /** PDF del manifiesto `interno`, `piloto` o `boleto` de la salida. */
    #[Route("/{id<\d+>}/manifiesto/{tipo<interno|piloto|boleto>}", name: "manifiesto", methods: ["GET"])]
    public function manifiesto(int $id, string $tipo, #[CurrentUser] Usuario $usuario, ManifiestoSalida $manifiestos, ManifiestoPdf $pdf): Response
    {
        $this->denyAccessUnlessGranted(self::VER);

        $manifiesto = $manifiestos->de($this->salida($id, Capacidad::SALIDA_VER));

        return new Response($pdf->generar($tipo, $manifiesto, $usuario->getUsername()), 200, [
            "Content-Type" => "application/pdf",
            "Content-Disposition" => sprintf('inline; filename="%s"', ManifiestoPdf::nombreArchivo($tipo, $manifiesto)),
        ]);
    }

    /** Cuántas futuras idénticas tiene la salida y cuántas tienen asientos (para confirmar la propagación). */
    #[Route("/{id<\d+>}/propagacion", name: "propagacion", methods: ["GET"])]
    public function propagacion(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);

        return $this->responder(function () use ($id) {
            $this->salida($id, Capacidad::SALIDA_VER);

            return $this->gestion->propagacion($id);
        });
    }

    /** `{ rutaId?, busId?, fecha?: AAAA-MM-DDTHH:MM, propagar?: bool }` */
    #[Route("/{id<\d+>}", name: "editar", methods: ["PUT"])]
    public function editar(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);
        $datos = $request->toArray();

        return $this->responder(function () use ($id, $datos) {
            $this->salida($id, Capacidad::SALIDA_EDITAR);

            return $this->gestion->editar($id, $datos, (bool) ($datos["propagar"] ?? false));
        });
    }

    /** `{ pausada: bool, motivo?: string }`: pausa o reanuda la venta de la salida en todos los canales (ADR-080). */
    #[Route("/{id<\d+>}/venta", name: "pausar_venta", methods: ["PUT"])]
    public function pausarVenta(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);
        $datos = $request->toArray();
        if (!is_bool($datos["pausada"] ?? null)) {
            return $this->json(["error" => "Indique `pausada` (true o false).", "codigo" => "pausada"], 400);
        }

        return $this->responder(function () use ($id, $datos) {
            $this->salida($id, Capacidad::SALIDA_EDITAR);

            return $this->gestion->pausarVenta($id, $datos["pausada"], is_string($datos["motivo"] ?? null) ? $datos["motivo"] : null);
        });
    }

    /** `{ propagar?: bool }` */
    #[Route("/{id<\d+>}/anular", name: "anular", methods: ["POST"])]
    public function anular(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ANULAR);
        $propagar = (bool) ($request->getContent() !== "" ? ($request->toArray()["propagar"] ?? false) : false);

        return $this->responder(function () use ($id, $propagar) {
            $this->salida($id, Capacidad::SALIDA_CANCELAR);

            return $this->gestion->anular($id, $propagar);
        });
    }

    /** `?propagar=1` */
    #[Route("/{id<\d+>}", name: "eliminar", methods: ["DELETE"])]
    public function eliminar(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ELIMINAR);

        return $this->responder(function () use ($id, $request) {
            $this->salida($id, Capacidad::SALIDA_ELIMINAR);

            return $this->gestion->eliminar($id, $request->query->getBoolean("propagar"));
        });
    }

    /**
     * Borra varias salidas (`{ ids }`, a lo sumo `MAX_ELIMINAR`). Las que no
     * se pueden borrar se omiten con su motivo: con asientos o historial de
     * boletos, en camino o terminadas, o de una empresa fuera del alcance.
     */
    #[Route("/eliminar", name: "eliminar_varias", methods: ["POST"])]
    public function eliminarVarias(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ELIMINAR);
        $ids = $request->toArray()["ids"] ?? null;
        if (!is_array($ids) || $ids === [] || count($ids) > self::MAX_ELIMINAR) {
            return $this->json(["error" => sprintf("Indique entre 1 y %d salidas.", self::MAX_ELIMINAR), "codigo" => "ids"], 400);
        }
        $ids = array_values(array_unique(array_map(intval(...), array_filter($ids, is_int(...)))));

        return $this->responder(function () use ($ids) {
            $permitidas = $fuera = [];
            foreach ($this->em->getRepository(Salida::class)->findBy(["id" => $ids]) as $s) {
                if ($this->autorizacion->puede(Capacidad::SALIDA_ELIMINAR, Ubicador::salida($s))) {
                    $permitidas[] = (int) $s->getId();
                } else {
                    $fuera[] = VistaSalida::referencia($s) + ["motivo" => "alcance"];
                }
            }
            $resultado = $permitidas === [] ? ["aplicadas" => [], "omitidas" => []] : $this->gestion->eliminarVarias($permitidas);
            $resultado["omitidas"] = [...$resultado["omitidas"], ...$fuera];

            return $resultado;
        });
    }

    /** La salida, si el usuario tiene esa capacidad sobre su empresa. */
    private function salida(int $id, Capacidad $capacidad): Salida
    {
        $salida = $this->em->find(Salida::class, $id)
            ?? throw new SalidaRechazada("La salida no existe.", "salida_inexistente", 404);
        if (!$this->autorizacion->puede($capacidad, Ubicador::salida($salida))) {
            throw new SalidaRechazada(Autorizacion::mensaje($capacidad, Ubicador::salida($salida)), "alcance", 403);
        }

        return $salida;
    }

    /** @param callable(): mixed $operacion */
    private function responder(callable $operacion, int $estado = 200): JsonResponse
    {
        return $this->json($operacion(), $estado);
    }
}
