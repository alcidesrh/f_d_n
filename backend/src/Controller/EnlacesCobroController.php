<?php

declare(strict_types=1);

namespace App\Controller;

use App\Acceso\Autorizacion;
use App\Acceso\Ubicacion;
use App\Entity\EnlaceCobro;
use App\Entity\Empresa;
use App\Entity\Usuario;
use App\Excepcion\ParametroInvalido;
use App\Venta\Comprador;
use App\Venta\Facturacion\CertificacionFallida;
use App\Venta\Facturacion\ConsultaContribuyente;
use App\Venta\Facturacion\Facturador;
use App\Venta\Pago\Enlace\EnlacesCobro;
use App\Venta\Pago\Enlace\TitularFactura;
use App\Venta\Pago\Enlace\UnidadVigencia;
use App\Venta\Pago\Enlace\Vigencia;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Attribute\AsController;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * «Cobros por enlace» (ADR-077): generar, ver y anular enlaces de cobro con
 * tarjeta y reintentar su factura, con `pago.enlace` sobre la empresa del
 * enlace. Errores: `{ error, codigo }`.
 */
#[AsController]
#[Route("/api/pagos/enlaces", name: "api_pagos_enlaces_")]
final class EnlacesCobroController extends AbstractController
{
    public const ENLACE = "pago.enlace";

    /** Empresa elegida al abrir la pantalla, si está en el alcance (por su nombre corto). */
    public const EMPRESA_PREDETERMINADA = "ROSITA";

    public function __construct(
        private readonly EnlacesCobro $enlaces,
        private readonly EntityManagerInterface $em,
    ) {}

    /**
     * Las empresas de su alcance, la que se elige al abrir y las unidades del
     * margen: `{ empresas: [{ id, nombre }], predeterminada, unidades: [{ value, label }] }`.
     */
    #[Route("/opciones", name: "opciones", methods: ["GET"])]
    public function opciones(Autorizacion $autorizacion): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ENLACE);
        $alcance = $autorizacion->alcance(self::ENLACE)->empresas();
        $qb = $this->em->createQueryBuilder()
            ->select("e")
            ->from(Empresa::class, "e")
            ->where("e.activa = true")
            ->orderBy("e.nombre", "ASC");
        if ($alcance !== null) {
            $qb->andWhere("e.id IN (:alcance)")->setParameter("alcance", $alcance === [] ? [0] : $alcance);
        }
        /** @var list<Empresa> $empresas */
        $empresas = $qb->getQuery()->getResult();
        $predeterminada = null;
        foreach ($empresas as $e) {
            if (mb_strtoupper(trim((string) $e->getNombreCorto())) === self::EMPRESA_PREDETERMINADA) {
                $predeterminada = $e->getId();
            }
        }

        return $this->json([
            "empresas" => array_map(static fn(Empresa $e) => ["id" => $e->getId(), "nombre" => $e->getNombreCorto()], $empresas),
            "predeterminada" => $predeterminada ?? ($empresas[0] ?? null)?->getId(),
            "unidades" => array_map(static fn(UnidadVigencia $u) => ["value" => $u->value, "label" => $u->etiqueta()], UnidadVigencia::cases()),
        ]);
    }

    /** `?empresa=`: los últimos 50 enlaces de la empresa, el más nuevo primero. */
    #[Route("", name: "listar", methods: ["GET"])]
    public function listar(Request $request): JsonResponse
    {
        $empresa = $this->empresa($request->query->get("empresa"));
        $this->denyAccessUnlessGranted(self::ENLACE, Ubicacion::empresa((int) $empresa->getId()));
        $enlaces = $this->enlaces->de($empresa);
        $ultimos = $this->enlaces->ultimosIntentos($enlaces);

        return $this->json([
            "items" => array_map(fn(EnlaceCobro $e) => $this->enlaces->fila($e, $this->url($e), $ultimos[(int) $e->getId()] ?? null), $enlaces),
        ]);
    }

    /** `{ empresa, cantidad, unidad, factura: { nit, nombre, correo } | null }` → la fila del enlace nuevo. */
    #[Route("", name: "generar", methods: ["POST"])]
    public function generar(Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $datos = $request->toArray();
        $empresa = $this->empresa($datos["empresa"] ?? null);
        $this->denyAccessUnlessGranted(self::ENLACE, Ubicacion::empresa((int) $empresa->getId()));
        $vigencia = Vigencia::de($datos["cantidad"] ?? null, $datos["unidad"] ?? null);
        $titular = is_array($datos["factura"] ?? null) ? TitularFactura::desdeArray($datos["factura"]) : null;

        $enlace = $this->enlaces->generar($usuario, $empresa, $vigencia, $titular);

        return $this->json($this->enlaces->fila($enlace, $this->url($enlace)), Response::HTTP_CREATED);
    }

    #[Route("/{id<\d+>}/anular", name: "anular", methods: ["POST"])]
    public function anular(int $id, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $enlace = $this->enlace($id);
        $this->enlaces->anular($enlace, $usuario);

        return $this->json($this->enlaces->fila($enlace, $this->url($enlace)));
    }

    /** Reintenta la factura pendiente de un enlace pagado. */
    #[Route("/{id<\d+>}/factura", name: "facturar", methods: ["POST"])]
    public function facturar(int $id): JsonResponse
    {
        $enlace = $this->enlace($id);
        $this->enlaces->facturar($enlace);

        return $this->json($this->enlaces->fila($enlace, $this->url($enlace)));
    }

    /** `?nit=`: razón social registrada en la SAT, para el titular de la factura. */
    #[Route("/nit", name: "nit", methods: ["GET"])]
    public function nit(Request $request, ConsultaContribuyente $contribuyentes): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::ENLACE);
        $nit = Facturador::normalizarNit((string) $request->query->get("nit"));
        if ($nit === "CF" || !Comprador::nitValido($nit)) {
            return $this->json(["error" => "NIT inválido (dígito verificador).", "codigo" => "nit_invalido"], Response::HTTP_UNPROCESSABLE_ENTITY);
        }
        try {
            $nombre = $contribuyentes->nombreDeNit($nit);
        } catch (CertificacionFallida $e) {
            return $this->json(["error" => $e->getMessage(), "codigo" => "sin_respuesta"], Response::HTTP_BAD_GATEWAY);
        }

        return $nombre === null
            ? $this->json(["error" => "La SAT no reconoce ese NIT.", "codigo" => "nit_inexistente"], Response::HTTP_NOT_FOUND)
            : $this->json(["nit" => $nit, "nombre" => $nombre]);
    }

    private function empresa(mixed $id): Empresa
    {
        $id = filter_var($id, FILTER_VALIDATE_INT);
        $empresa = $id !== false ? $this->em->find(Empresa::class, $id) : null;

        return $empresa ?? throw new ParametroInvalido("Elija la empresa que cobra.");
    }

    /** El enlace, si su empresa está en el alcance de `pago.enlace`. */
    private function enlace(int $id): EnlaceCobro
    {
        $enlace = $this->em->find(EnlaceCobro::class, $id) ?? throw $this->createNotFoundException("Enlace de cobro no encontrado.");
        $this->denyAccessUnlessGranted(self::ENLACE, Ubicacion::empresa((int) $enlace->getEmpresa()->getId()));

        return $enlace;
    }

    /** Lo que se comparte: abre el formulario en el idioma del navegador de quien lo abre. */
    private function url(EnlaceCobro $enlace): string
    {
        return $this->generateUrl("pagina", ["ruta" => "cobro/" . $enlace->getToken()->toRfc4122()], UrlGeneratorInterface::ABSOLUTE_URL);
    }
}
