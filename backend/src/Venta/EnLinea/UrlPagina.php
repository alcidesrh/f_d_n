<?php

declare(strict_types=1);

namespace App\Venta\EnLinea;

use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Routing\Generator\UrlGeneratorInterface;

/**
 * Enlaces absolutos a la página web pública (`/pagina/{ruta}`).
 *
 * Con `PAGINA_ORIGEN` (el dominio público de la página) el enlace sale de ese dominio, también cuando lo
 * arma un worker del correo: un worker no tiene petición y `ABSOLUTE_URL` tomaría `DEFAULT_URI`, el dominio
 * del personal. Sin la variable, es el mismo host que la petición o `DEFAULT_URI`, como antes.
 */
final class UrlPagina
{
    public function __construct(
        private readonly UrlGeneratorInterface $urls,
        #[Autowire(env: "default::PAGINA_ORIGEN")] private readonly ?string $origen,
    ) {}

    /** @param array<string, scalar> $parametros */
    public function absoluta(string $ruta, array $parametros = []): string
    {
        $parametros = ["ruta" => $ruta] + $parametros;
        $origen = rtrim((string) $this->origen, "/");
        if ($origen === "") {
            return $this->urls->generate("pagina", $parametros, UrlGeneratorInterface::ABSOLUTE_URL);
        }

        return $origen . $this->urls->generate("pagina", $parametros, UrlGeneratorInterface::ABSOLUTE_PATH);
    }
}
