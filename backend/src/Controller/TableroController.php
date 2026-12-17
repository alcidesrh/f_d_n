<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Autorizacion;
use App\Acceso\Capacidad;
use App\Entity\Usuario;
use App\Tablero\ConsultaTablero;
use App\Tablero\FiltroDistribucion;
use App\Tablero\Periodo;
use App\Tablero\TableroEnCache;
use Psr\Clock\ClockInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Tablero de gestión de la portada: venta, ocupación, rutas, demanda,
 * operación del día y alertas. Mismo permiso que los reportes de venta
 * (`reporte.ventas`): son las mismas cifras, resumidas. Cada quien suma las
 * empresas de su alcance que elija (`?empresas=1,3`; `?empresa=` sigue
 * valiendo) o, sin elegir, todas las de su alcance. `?dias=` 1, 7 (por defecto), 30 o 90. Las
 * cifras salen de una copia que el worker rehace cada minuto (`TableroEnCache`).
 * Aparte, `/distribucion`: cómo se reparte lo vendido en un día o un rango.
 */
#[AsController]
#[Route("/api/tablero", name: "api_tablero")]
final class TableroController extends AbstractController
{
    public function __construct(
        private readonly ConsultaTablero $consulta,
        private readonly TableroEnCache $copias,
        private readonly ClockInterface $reloj,
        private readonly Autorizacion $autorizacion,
    ) {}

    #[Route("", name: "", methods: ["GET"])]
    public function __invoke(Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(ReporteController::VER);

        try {
            $periodo = Periodo::desde($request->query->get("dias"), \DateTimeImmutable::createFromInterface($this->reloj->now()));
        } catch (\InvalidArgumentException $e) {
            return $this->json(["error" => $e->getMessage(), "codigo" => "periodo_invalido"], 400);
        }
        // Alcance (ADR-039): el tablero es de empresas enteras (todas sus
        // estaciones). Se suman las pedidas (`?empresas=1,3`, o `?empresa=3`)
        // que estén en su alcance; sin ninguna, todas las de su alcance.
        $todas = false;
        $empresas = [];
        foreach ($this->autorizacion->alcance(Capacidad::REPORTE_VENTAS)->ambitos() as $a) {
            if ($a->estaciones === null) {
                $todas = $todas || $a->empresas === null;
                $empresas = [...$empresas, ...($a->empresas ?? [])];
            }
        }
        $empresas = array_values(array_unique($empresas));
        sort($empresas);
        if (!$todas && $empresas === []) {
            return $this->json(["error" => "El tablero es por empresa: su alcance es por estación.", "codigo" => "alcance"], 403);
        }
        $pedidas = self::pedidas($request);
        if (!$todas) {
            $pedidas = array_values(array_intersect($pedidas, $empresas));
        }
        // null = todas (sin límite); con alcance, sin pedidas, todas las suyas.
        $elegidas = $pedidas !== [] ? $pedidas : ($todas ? null : $empresas);

        return $this->json([
            "alcance" => [
                "empresa" => $elegidas !== null && count($elegidas) === 1 ? $elegidas[0] : null,
                "elegidas" => $elegidas,
                "fija" => !$todas && count($empresas) === 1,
            ],
            "empresas" => $this->consulta->empresas($todas ? null : $empresas, soloActivas: true),
            "moneda" => ConsultaTablero::MONEDA,
        ] + $this->copias->leer($periodo->dias, $elegidas));
    }

    /**
     * Las empresas pedidas: `?empresas=1,3` o la de antes, `?empresa=3`.
     *
     * @return list<int>
     */
    private static function pedidas(Request $request): array
    {
        $texto = $request->query->get("empresas") ?? $request->query->get("empresa");
        if (!is_scalar($texto)) {
            return [];
        }
        $ids = array_map("intval", array_filter(explode(",", (string) $texto), static fn(string $x) => ctype_digit(trim($x))));
        $ids = array_values(array_unique(array_filter($ids, static fn(int $x) => $x > 0)));
        sort($ids);

        return $ids;
    }

    /**
     * Cómo se reparte lo vendido en un día o un rango (`?desde=&hasta=`,
     * `AAAA-MM-DD`; por defecto hoy): por canal, punto de venta, usuario y
     * tipo de boleto. Con `?empresas=1,3`, solo esas; sin ellas, todas las de
     * su alcance. Se calcula en la petición: el rango es libre y no hay copia.
     */
    #[Route("/distribucion", name: "_distribucion", methods: ["GET"])]
    public function distribucion(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(ReporteController::VER);

        $alcance = $this->autorizacion->alcance(Capacidad::REPORTE_VENTAS);
        $ahora = \DateTimeImmutable::createFromInterface($this->reloj->now());
        $filtro = FiltroDistribucion::desdeQuery($request->query->all(), $ahora);

        return $this->json([
            "elegidas" => $filtro->empresas,
            "empresas" => $this->consulta->empresas($alcance->empresas(), soloActivas: true),
            "moneda" => ConsultaTablero::MONEDA,
            "generado" => $ahora->format(DATE_ATOM),
        ] + $this->consulta->distribucion($filtro, $alcance)->toArray());
    }
}
