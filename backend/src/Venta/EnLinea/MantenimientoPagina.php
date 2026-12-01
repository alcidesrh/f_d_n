<?php

declare(strict_types=1);

namespace App\Venta\EnLinea;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\RedirectResponse;
use Symfony\Component\HttpFoundation\Request;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Twig\Environment;

/**
 * Página en mantenimiento (`ConfiguracionPagina::mantenimiento`, el
 * `desactivar_pagina` del legado): en el dominio público de la página
 * (`PAGINA_PUBLICA_HOSTS`) toda ruta de la página lleva a
 * `/pagina/mantenimiento` (503) y la API pública deja de vender. En el
 * dominio del personal la página se sigue viendo, para revisarla antes de
 * volver a abrirla.
 *
 * Lo que ya está pagándose termina: el cobro y sus pasos de 3-D Secure, la
 * vuelta del banco y el resultado de la compra siguen respondiendo.
 */
final class MantenimientoPagina
{
    public const RUTA = "/pagina/mantenimiento";

    /** @var list<string> */
    private readonly array $hosts;

    public function __construct(
        private readonly AjustesPagina $ajustes,
        private readonly Environment $twig,
        #[Autowire(env: "default::PAGINA_PUBLICA_HOSTS")] ?string $hosts,
    ) {
        $this->hosts = self::hosts($hosts);
    }

    /** Antes del enrutador y del firewall: la página pública no tiene sesión. */
    #[AsEventListener(KernelEvents::REQUEST, priority: 40)]
    public function __invoke(RequestEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }
        $request = $event->getRequest();
        if (!in_array(strtolower($request->getHost()), $this->hosts, true)) {
            return;
        }
        $ruta = $request->getPathInfo();
        $accion = self::accion($ruta);
        if ($accion === null) {
            return;
        }
        $mantenimiento = $this->ajustes->enMantenimiento();
        $respuesta = match (true) {
            $accion === "pagina" && $ruta === self::RUTA => $mantenimiento
                ? $this->pagina($request)
                : new RedirectResponse("/pagina/", Response::HTTP_FOUND, ["Cache-Control" => "no-store"]),
            !$mantenimiento => null,
            $accion === "pagina" => new RedirectResponse(self::RUTA, Response::HTTP_FOUND, ["Cache-Control" => "no-store"]),
            default => new JsonResponse(
                ["error" => "La página está en mantenimiento. Vuelva a intentarlo en unos minutos.", "codigo" => "mantenimiento"],
                Response::HTTP_SERVICE_UNAVAILABLE,
                ["Retry-After" => "600", "Cache-Control" => "no-store"],
            ),
        };
        if ($respuesta !== null) {
            $event->setResponse($respuesta);
        }
    }

    /**
     * Qué es la ruta para el mantenimiento: `pagina` (HTML de la página),
     * `api` (la API pública que vende) o null (no se toca: el pago en
     * curso, la vuelta del banco, el resultado de la compra).
     */
    public static function accion(string $ruta): ?string
    {
        if ($ruta === "/pagina" || str_starts_with($ruta, "/pagina/")) {
            return "pagina";
        }
        if (!str_starts_with($ruta, "/api/publico/")) {
            return null;
        }
        $resto = substr($ruta, strlen("/api/publico/"));
        $enCurso = str_starts_with($resto, "pagos/")
            || str_starts_with($resto, "compras/")
            // Apartar asientos (`POST carritos`) no: es empezar una compra.
            || preg_match('#^carritos/[^/]+(/pago|/huella)?$#', $resto) === 1;

        return $enCurso ? null : "api";
    }

    /**
     * Los nombres de `PAGINA_PUBLICA_HOSTS` («transportesfuentedelnorte.com
     * www.transportesfuentedelnorte.com», con o sin esquema y puerto).
     *
     * @return list<string>
     */
    public static function hosts(?string $valor): array
    {
        $hosts = [];
        foreach (preg_split('/[\s,]+/', (string) $valor, -1, PREG_SPLIT_NO_EMPTY) ?: [] as $parte) {
            $host = parse_url(str_contains($parte, "://") ? $parte : "//" . $parte, PHP_URL_HOST);
            if (is_string($host) && $host !== "") {
                $hosts[] = strtolower($host);
            }
        }

        return array_values(array_unique($hosts));
    }

    private function pagina(Request $request): Response
    {
        $idioma = $request->getPreferredLanguage(["es", "en"]) ?? "es";

        return new Response($this->twig->render("pagina/mantenimiento.html.twig", ["idioma" => $idioma]), Response::HTTP_SERVICE_UNAVAILABLE, [
            "Content-Type" => "text/html; charset=utf-8",
            "Retry-After" => "600",
            "Cache-Control" => "no-store",
            "Vary" => "Accept-Language",
        ]);
    }
}
