<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Autorizacion;
use App\Acceso\Capacidad;
use App\Acceso\Ubicador;
use App\Entity\Salida;
use App\Entity\Usuario;
use App\Salida\SalidaRechazada;
use App\Salida\Traslado\InformeTraslado;
use App\Salida\Traslado\SolicitudTraslado;
use App\Salida\Traslado\TrasladoBoletos;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Traslado de boletos (ADR-079): cambiar el bus de una salida con sus
 * boletos o pasar pasajeros a otra salida, también de otra empresa. Hace
 * falta `salida.editar` sobre cada salida que cambia; el informe,
 * `salida.ver` sobre las del traslado.
 * Errores: `{ error, codigo }` (`SalidaRechazada`).
 */
#[AsController]
#[Route("/api/gestion-salidas", name: "api_traslado_")]
final class TrasladoController extends AbstractController
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly TrasladoBoletos $traslados,
        private readonly Autorizacion $autorizacion,
    ) {}

    /** `?bus=<id>` (cambio de bus) o `?salida=<id>` (pasar pasajeros): los dos croquis con sus boletos. */
    #[Route("/{id<\d+>}/traslado", name: "vista", methods: ["GET"])]
    public function vista(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(SalidaController::EDITAR);
        $origen = $this->salida($id);
        $bus = $request->query->getInt("bus") ?: null;
        $destino = $request->query->getInt("salida") ?: null;
        if (($bus === null) === ($destino === null)) {
            throw new SalidaRechazada("Indique el bus nuevo o la salida a la que se pasan los pasajeros.", "destino");
        }

        return $this->json($this->traslados->vista($origen, $bus, $destino === null ? null : $this->salida($destino)));
    }

    /**
     * Salidas a las que se pueden pasar pasajeros, de las empresas donde el
     * usuario edita salidas. `?empresa=`, `?ruta=` y `?fecha=YYYY-MM-DD` (ese
     * día; sin ella, cerca de la fecha de la salida).
     */
    #[Route("/{id<\d+>}/traslado/salidas", name: "candidatas", methods: ["GET"])]
    public function candidatas(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(SalidaController::EDITAR);
        $fecha = $request->query->getString("fecha");
        $dia = \DateTimeImmutable::createFromFormat("!Y-m-d", $fecha);
        if ($fecha !== "" && ($dia === false || $dia->format("Y-m-d") !== $fecha)) {
            throw new SalidaRechazada("La fecha debe ser AAAA-MM-DD.", "fecha_invalida");
        }

        return $this->json(["items" => $this->traslados->candidatas(
            $this->salida($id),
            $this->autorizacion->alcance(Capacidad::SALIDA_EDITAR),
            $request->query->getInt("empresa") ?: null,
            $request->query->getInt("ruta") ?: null,
            $dia ?: null,
        )]);
    }

    /** Body de `SolicitudTraslado::desdeArray`. Devuelve `{ traslado, movidos, salidas, facturas }` (`facturas`: las nuevas de las ventas que pasaron a otra empresa). */
    #[Route("/{id<\d+>}/traslado", name: "guardar", methods: ["POST"])]
    public function guardar(int $id, Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(SalidaController::EDITAR);
        $solicitud = SolicitudTraslado::desdeArray($request->toArray());
        $this->salida($id);
        if ($solicitud->salidaId !== null) {
            $this->salida($solicitud->salidaId);
        }

        return $this->json($this->traslados->guardar($id, $solicitud));
    }

    /** PDF con lo que cambió en un traslado: salida, bus y asiento de antes y de ahora por boleto. */
    #[Route("/traslados/{traslado<[0-9a-f-]{36}>}/informe", name: "informe", methods: ["GET"])]
    public function informe(string $traslado, InformeTraslado $informe, #[CurrentUser] Usuario $usuario): Response
    {
        $this->denyAccessUnlessGranted(SalidaController::VER);
        $datos = $informe->datos($traslado);
        foreach ($datos["salidas"] as $s) {
            $this->exigir(Capacidad::SALIDA_VER, $s);
        }

        return new Response($informe->pdf($datos, $usuario->getUsername()), 200, [
            "Content-Type" => "application/pdf",
            "Content-Disposition" => sprintf('inline; filename="%s"', InformeTraslado::nombreArchivo($traslado)),
        ]);
    }

    /** La salida, si el usuario puede editarla (su empresa está en su alcance). */
    private function salida(int $id): Salida
    {
        $salida = $this->em->find(Salida::class, $id)
            ?? throw new SalidaRechazada("La salida no existe.", "salida_inexistente", 404);
        $this->exigir(Capacidad::SALIDA_EDITAR, $salida);

        return $salida;
    }

    private function exigir(Capacidad $capacidad, Salida $salida): void
    {
        if (!$this->autorizacion->puede($capacidad, Ubicador::salida($salida))) {
            throw new SalidaRechazada(Autorizacion::mensaje($capacidad, Ubicador::salida($salida)), "alcance", 403);
        }
    }
}
