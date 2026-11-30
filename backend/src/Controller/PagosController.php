<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Autorizacion;
use App\Acceso\Ubicacion;
use App\Entity\CredencialPago;
use App\Entity\Empresa;
use App\Entity\Usuario;
use App\Excepcion\ParametroInvalido;
use App\Venta\Pago\Transacciones\BusquedaTransacciones;
use App\Venta\Pago\Transacciones\ConsultaTransacciones;
use App\Venta\Pago\Transacciones\Reembolsos;
use App\Venta\Pago\Transacciones\TransaccionesActivas;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * «Transacciones con tarjeta» (ADR-075): búsqueda y detalle en la pasarela
 * con el comercio de cada empresa (`pago.ver`) y devoluciones de los cobros
 * del sistema (`pago.reembolsar`), ambas con alcance por empresa. Errores:
 * `{ error, codigo }`.
 */
#[AsController]
#[Route("/api/pagos", name: "api_pagos_")]
final class PagosController extends AbstractController
{
    public const VER = "pago.ver";
    public const REEMBOLSAR = "pago.reembolsar";

    public function __construct(
        private readonly ConsultaTransacciones $consulta,
    ) {}

    /**
     * Las empresas cuyo comercio puede consultar (con la pasarela simulada,
     * todas las de su alcance): `{ empresas: [{ id, nombre, reembolsar }], simulada }`.
     */
    #[Route("/empresas", name: "empresas", methods: ["GET"])]
    public function empresas(Autorizacion $autorizacion, EntityManagerInterface $em, TransaccionesActivas $activas): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER);
        $alcance = $autorizacion->alcance(self::VER)->empresas();
        $simulada = $activas->sonSimuladas();
        $qb = $em->createQueryBuilder()
            ->select("e")
            ->from(Empresa::class, "e")
            ->where("e.activa = true")
            ->orderBy("e.nombre", "ASC");
        if ($alcance !== null) {
            $qb->andWhere("e.id IN (:alcance)")->setParameter("alcance", $alcance === [] ? [0] : $alcance);
        }
        if (!$simulada) {
            $qb->andWhere(sprintf("EXISTS (SELECT c.id FROM %s c WHERE c.empresa = e)", CredencialPago::class));
        }

        return $this->json([
            "empresas" => array_map(fn(Empresa $e) => [
                "id" => $e->getId(),
                "nombre" => $e->getNombreCorto(),
                "reembolsar" => $this->isGranted(self::REEMBOLSAR, Ubicacion::empresa($e->getId())),
            ], $qb->getQuery()->getResult()),
            "simulada" => $simulada,
        ]);
    }

    /** `?empresa=&desde=&hasta=&referencia=&tarjeta=&monto=&pagina=` (ver `BusquedaTransacciones::desdeQuery`). */
    #[Route("/transacciones", name: "transacciones", methods: ["GET"])]
    public function transacciones(Request $request): JsonResponse
    {
        $busqueda = BusquedaTransacciones::desdeQuery($request->query->all(), new \DateTimeImmutable("today"));
        $this->denyAccessUnlessGranted(self::VER, Ubicacion::empresa($busqueda->empresa));

        return $this->json($this->consulta->buscar($busqueda));
    }

    /** `{ id, empresa, disponible, transaccion, compra, devolucion, reembolsos, tope, simulada }` (`tope` solo con `pago.reembolsar`). */
    #[Route("/transacciones/{empresa<\d+>}/{id<[A-Za-z0-9-]{1,64}>}", name: "transaccion", methods: ["GET"])]
    public function transaccion(int $empresa, string $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::VER, Ubicacion::empresa($empresa));

        return $this->json($this->consulta->detalle($empresa, $id, $this->isGranted(self::REEMBOLSAR, Ubicacion::empresa($empresa))));
    }

    /** `{ monto: "125.50", motivo }` → `{ reembolso, detalle }`; el reembolso puede quedar rechazado o incierto. */
    #[Route("/transacciones/{empresa<\d+>}/{id<[A-Za-z0-9-]{1,64}>}/reembolso", name: "reembolso", methods: ["POST"])]
    public function reembolso(int $empresa, string $id, Request $request, Reembolsos $reembolsos, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::REEMBOLSAR, Ubicacion::empresa($empresa));
        $datos = $request->toArray();
        $monto = is_scalar($datos["monto"] ?? null) ? trim((string) $datos["monto"]) : "";
        if (!preg_match('/^\d{1,7}(\.\d{1,2})?$/', $monto)) {
            throw new ParametroInvalido("Indique cuánto devolver, en quetzales (por ejemplo 125.50).");
        }
        $fila = $reembolsos->reembolsar($usuario, $empresa, $id, (int) round((float) $monto * 100), (string) ($datos["motivo"] ?? ""));

        return $this->json([
            "reembolso" => ConsultaTransacciones::fila($fila),
            "detalle" => $this->consulta->detalle($empresa, $id, true),
        ]);
    }

    /**
     * `{ motivo }` → `{ reembolso, detalle }`: la devolución sin respuesta
     * `fila` queda rechazada («no salió») o, si la pasarela la muestra, aprobada.
     */
    #[Route("/transacciones/{empresa<\d+>}/{id<[A-Za-z0-9-]{1,64}>}/reembolso/{fila<\d+>}/no-salio", name: "reembolso_no_salio", methods: ["POST"])]
    public function noSalio(int $empresa, string $id, int $fila, Request $request, Reembolsos $reembolsos, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::REEMBOLSAR, Ubicacion::empresa($empresa));
        $resuelta = $reembolsos->noSalio($usuario, $empresa, $id, $fila, (string) ($request->toArray()["motivo"] ?? ""));

        return $this->json([
            "reembolso" => ConsultaTransacciones::fila($resuelta),
            "detalle" => $this->consulta->detalle($empresa, $id, true),
        ]);
    }
}
