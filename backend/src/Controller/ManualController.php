<?php

declare(strict_types=1);

namespace App\Controller;

use App\Entity\ManualRecurso;
use App\Entity\Usuario;
use App\Http\Parametros;
use App\Manual\Manual;
use App\Manual\ManualRechazado;
use App\Manual\Recursos;
use Doctrine\ORM\EntityManagerInterface;
use Symfony\Bundle\FrameworkBundle\Controller\AbstractController;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpFoundation\ResponseHeaderBag;
use Symfony\Component\Routing\Attribute\Route;
use Symfony\Component\Security\Http\Attribute\CurrentUser;

/**
 * Manual de uso (ADR-083). Cualquier usuario con sesión lee el índice y
 * los tutoriales publicados; editar (`?editar=1`, los borradores y todo lo
 * que escribe, también la biblioteca de archivos) pide `manual.editar`.
 * Los archivos se sirven por URL firmada, sin Bearer.
 */
#[Route("/api/manual", name: "api_manual_")]
final class ManualController extends AbstractController
{
    public const EDITAR = "manual.editar";

    public function __construct(
        private readonly Manual $manual,
        private readonly Recursos $recursos,
        private readonly EntityManagerInterface $em,
    ) {}

    /** `{ puedeEditar, entradas }`; con `?editar=1`, también los borradores. */
    #[Route("", name: "indice", methods: ["GET"])]
    public function indice(Request $request): JsonResponse
    {
        $puede = $this->isGranted(self::EDITAR);
        $todo = $request->query->getBoolean("editar");
        if ($todo) {
            $this->denyAccessUnlessGranted(self::EDITAR);
        }

        return $this->json(["puedeEditar" => $puede, "entradas" => $this->manual->indice($todo)]);
    }

    /** La entrada con sus bloques y sus archivos. Un borrador, solo para quien edita. */
    #[Route("/entradas/{id<\d+>}", name: "entrada", methods: ["GET"])]
    public function entrada(int $id): JsonResponse
    {
        return $this->json($this->manual->entrada($id, $this->isGranted(self::EDITAR)));
    }

    /** `{ tipo: tema|tutorial, padre?, titulo, icono?, resumen?, visible? }` (en borrador si no) → `{ entradas, entrada }` */
    #[Route("/entradas", name: "crear", methods: ["POST"])]
    public function crear(Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json($this->manual->crear($request->toArray(), $usuario), 201);
    }

    /** `{ titulo, icono?, resumen?, visible?, bloques? }` → `{ entradas, entrada }` */
    #[Route("/entradas/{id<\d+>}", name: "guardar", methods: ["PUT"])]
    public function guardar(int $id, Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json($this->manual->guardar($id, $request->toArray(), $usuario));
    }

    /**
     * `{ visible }`: publicar (con los temas que la contienen y, si es un
     * tema, todo lo que tiene dentro) o pasar a borrador → `{ entradas, entrada, publicadas }`
     */
    #[Route("/entradas/{id<\d+>}/publicacion", name: "publicar", methods: ["PUT"])]
    public function publicar(int $id, Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json($this->manual->publicar($id, (bool) ($request->toArray()["visible"] ?? false), $usuario));
    }

    /** Con todo lo que cuelga de ella → `{ entradas }` */
    #[Route("/entradas/{id<\d+>}", name: "eliminar", methods: ["DELETE"])]
    public function eliminar(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json(["entradas" => $this->manual->eliminar($id)]);
    }

    /** `{ arbol: [{ id, hijos?: [...] }] }` con todas las entradas → `{ entradas }` */
    #[Route("/orden", name: "ordenar", methods: ["PUT"])]
    public function ordenar(Request $request): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json(["entradas" => $this->manual->ordenar($request->toArray())]);
    }

    /** La biblioteca: `{ recursos }`, cada uno con los tutoriales que lo usan. */
    #[Route("/recursos", name: "recursos", methods: ["GET"])]
    public function recursos(): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json(["recursos" => $this->manual->recursos()]);
    }

    /**
     * Una parte de una subida (`Recursos::recibirParte`): multipart, campo
     * `archivo`; `?subida=&desde=&total=&nombre=`. → `{ recibidos, recurso }`
     * (`recurso` llega con la última parte).
     */
    #[Route("/recursos", name: "subir", methods: ["POST"])]
    public function subir(Request $request, #[CurrentUser] Usuario $usuario): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);
        $q = $request->query;
        $parte = $request->files->get("archivo") ?? throw new ManualRechazado("Falta el archivo.", "parte_invalida");
        $r = $this->recursos->recibirParte(
            $usuario,
            (string) $q->get("subida", ""),
            Parametros::entero($q->get("desde"), "desde") ?? 0,
            Parametros::entero($q->get("total"), "total") ?? 0,
            Parametros::texto($q->get("nombre"), 200) ?? "archivo",
            $parte,
        );

        return $this->json(["recibidos" => $r["recibidos"], "recurso" => $r["recurso"] ? $this->recursos->presentar($r["recurso"]) : null], $r["recurso"] ? 201 : 200);
    }

    /** Solo si ningún tutorial lo usa → `{ recursos }` */
    #[Route("/recursos/{id<\d+>}", name: "eliminar_recurso", methods: ["DELETE"])]
    public function eliminarRecurso(int $id): JsonResponse
    {
        $this->denyAccessUnlessGranted(self::EDITAR);

        return $this->json(["recursos" => $this->manual->eliminarRecurso($id)]);
    }

    /**
     * Contenido de un archivo por URL firmada (pública: la usan `<img>`,
     * `<video>` y los enlaces de los documentos). Los videos se sirven por
     * rangos (`Range`), para adelantar sin bajarlos enteros. `?descargar=1`
     * lo baja.
     */
    #[Route("/recursos/{id<\d+>}/{firma<[0-9a-f]{32}>}", name: "archivo", methods: ["GET"])]
    public function archivo(int $id, string $firma, Request $request): Response
    {
        $recurso = $this->recursos->firmaValida($id, $firma, $request->query->getInt("exp")) ? $this->em->find(ManualRecurso::class, $id) : null;
        $ruta = $recurso ? $this->recursos->absoluta($recurso->getRuta()) : null;
        if ($ruta === null || !is_file($ruta)) {
            return new Response("Archivo no disponible.", Response::HTTP_NOT_FOUND);
        }
        $enLinea = !$request->query->getBoolean("descargar") && ($recurso->getMime() === "application/pdf" || !str_starts_with($recurso->getMime(), "application/"));
        $respuesta = new BinaryFileResponse($ruta, headers: ["Content-Type" => $recurso->getMime()]);
        $respuesta->setContentDisposition($enLinea ? ResponseHeaderBag::DISPOSITION_INLINE : ResponseHeaderBag::DISPOSITION_ATTACHMENT, $recurso->getNombre(), "archivo");
        $respuesta->setPrivate();
        $respuesta->setMaxAge(6 * 3600);
        $respuesta->headers->set("X-Content-Type-Options", "nosniff");
        $respuesta->headers->set("Content-Security-Policy", "sandbox; default-src 'none'; img-src 'self'; media-src 'self'; style-src 'unsafe-inline'");

        return $respuesta;
    }
}
