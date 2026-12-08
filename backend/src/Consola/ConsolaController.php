<?php

declare(strict_types=1);

namespace App\Consola;

use App\Acceso\Capacidad;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;

/**
 * Los comandos de la administración (ADR-081): el catálogo de un tema (los
 * de consola y los del servidor) y sus operaciones.
 *
 * - Ver: `config.editar`.
 * - Correr o cancelar: `sistema.comandos`.
 */
#[AsController]
#[Route("/api/consola", name: "api_consola_")]
final class ConsolaController extends AbstractController
{
    public function __construct(private readonly OperacionesConsola $operaciones) {}

    /** `GET /api/consola/comandos?tema=` → `{ comandos, host, operaciones, puedeEjecutar }` */
    #[Route("/comandos", name: "comandos", methods: ["GET"])]
    public function comandos(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);
        $tema = $this->tema($request);

        return $this->json([
            "tema" => $tema?->value,
            "comandos" => array_map(static fn(ComandoAdministrable $c) => $c->toArray(), CatalogoComandos::administrables($tema)),
            "host" => array_map(static fn(ComandoHost $c) => $c->toArray(), CatalogoComandos::host($tema)),
            "operaciones" => $this->operaciones->listar($tema),
            "puedeEjecutar" => $this->isGranted(Capacidad::SISTEMA_COMANDOS->value),
        ]);
    }

    #[Route("/operaciones", name: "operaciones", methods: ["GET"])]
    public function operaciones(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);

        return $this->json(["operaciones" => $this->operaciones->listar($this->tema($request), $request->query->getInt("limite", 30))]);
    }

    /** `{comando, parametros: {nombre: valor}}` → 202 `{id}`; 409 si ese comando ya está en cola o corriendo. */
    #[Route("/operaciones", name: "solicitar", methods: ["POST"])]
    public function solicitar(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::SISTEMA_COMANDOS->value);
        $datos = $request->toArray();
        $parametros = $datos["parametros"] ?? [];
        if (!is_string($datos["comando"] ?? null) || !is_array($parametros)) {
            return $this->json(["error" => "Faltan `comando` y `parametros`.", "codigo" => "datos_invalidos"], 422);
        }
        $id = $this->operaciones->solicitar($datos["comando"], $parametros, $this->getUser()?->getUserIdentifier() ?? "?");

        return $this->json(["id" => $id, "operacion" => $this->operaciones->ver($id)], 202);
    }

    #[Route("/operaciones/{id}", name: "ver", methods: ["GET"], requirements: ["id" => "\\d+"])]
    public function ver(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::CONFIG_EDITAR->value);
        $operacion = $this->operaciones->ver($id);

        return $operacion === null
            ? $this->json(["error" => "No existe esa operación.", "codigo" => "operacion_inexistente"], 404)
            : $this->json($operacion);
    }

    #[Route("/operaciones/{id}/cancelar", name: "cancelar", methods: ["POST"], requirements: ["id" => "\\d+"])]
    public function cancelar(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(Capacidad::SISTEMA_COMANDOS->value);
        if (!$this->operaciones->cancelar($id, $this->getUser()?->getUserIdentifier() ?? "?")) {
            return $this->json(["error" => "Solo se cancela una operación que todavía no empezó.", "codigo" => "operacion_en_marcha"], 409);
        }

        return $this->json($this->operaciones->ver($id));
    }

    private function tema(Request $request): ?Tema
    {
        $valor = $request->query->getString("tema");

        return $valor === "" ? null : (Tema::tryFrom($valor) ?? throw new ComandoRechazado("Tema desconocido: {$valor}.", "tema_invalido"));
    }
}
