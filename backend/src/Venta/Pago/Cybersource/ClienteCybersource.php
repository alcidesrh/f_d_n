<?php

declare(strict_types=1);

namespace App\Venta\Pago\Cybersource;

use Psr\Clock\ClockInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/**
 * API REST de Cybersource con autenticación HTTP Signature (HMAC-SHA256
 * sobre host, fecha, método + ruta, digest del cuerpo y merchant id).
 * La URL está en `ConfiguracionCybersource`: https://apitest.cybersource.com
 * (pruebas) o https://api.cybersource.com (producción).
 */
final class ClienteCybersource
{
    public function __construct(
        private readonly HttpClientInterface $http,
        private readonly ClockInterface $reloj,
        private readonly AjustesCybersource $ajustes,
    ) {}

    /**
     * @param array<string, mixed> $cuerpo
     * @param int                  $maximo segundos que puede tardar la respuesta completa
     *
     * @return array{0: int, 1: array<string, mixed>} código HTTP y respuesta
     *
     * @throws \Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface sin respuesta
     */
    public function post(Comercio $comercio, string $ruta, array $cuerpo, int $maximo = 45): array
    {
        return $this->enviar($comercio, "POST", $ruta, json_encode($cuerpo, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $maximo);
    }

    /**
     * @return array{0: int, 1: array<string, mixed>} código HTTP y respuesta
     *
     * @throws \Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface sin respuesta
     */
    public function get(Comercio $comercio, string $ruta, int $maximo = 45): array
    {
        return $this->enviar($comercio, "GET", $ruta, null, $maximo);
    }

    /** @return array{0: int, 1: array<string, mixed>} */
    private function enviar(Comercio $comercio, string $metodo, string $ruta, ?string $json, int $maximo): array
    {
        $url = $this->ajustes->actual()->getUrl();
        $host = (string) parse_url($url, PHP_URL_HOST);
        $fecha = $this->reloj->now()->setTimezone(new \DateTimeZone("UTC"))->format("D, d M Y H:i:s") . " GMT";

        $respuesta = $this->http->request($metodo, rtrim($url, "/") . $ruta, [
            "headers" => [
                "Accept" => "application/hal+json;charset=utf-8",
                ...($json !== null ? ["Content-Type" => "application/json;charset=utf-8"] : []),
                ...self::firmar($comercio, $host, $metodo, $ruta, $fecha, $json),
            ],
            ...($json !== null ? ["body" => $json] : []),
            "timeout" => 30,
            "max_duration" => $maximo,
        ]);
        $codigo = $respuesta->getStatusCode();
        $texto = $respuesta->getContent(false);
        $datos = json_decode($texto, true);

        return [$codigo, is_array($datos) ? $datos : []];
    }

    /**
     * Encabezados de autenticación (HTTP Signature de Cybersource).
     *
     * @return array<string, string>
     */
    public static function firmar(Comercio $comercio, string $host, string $metodo, string $ruta, string $fecha, ?string $cuerpo): array
    {
        $encabezados = ["v-c-merchant-id" => $comercio->id, "Date" => $fecha, "Host" => $host];
        $lineas = ["host: {$host}", "date: {$fecha}", "request-target: " . strtolower($metodo) . " {$ruta}"];
        $nombres = "host date request-target";
        if ($cuerpo !== null) {
            $digest = "SHA-256=" . base64_encode(hash("sha256", $cuerpo, true));
            $encabezados["Digest"] = $digest;
            $lineas[] = "digest: {$digest}";
            $nombres .= " digest";
        }
        $lineas[] = "v-c-merchant-id: {$comercio->id}";
        $nombres .= " v-c-merchant-id";

        $firma = base64_encode(hash_hmac("sha256", implode("\n", $lineas), (string) base64_decode($comercio->secreto, true), true));
        $encabezados["Signature"] = sprintf(
            'keyid="%s", algorithm="HmacSHA256", headers="%s", signature="%s"',
            $comercio->llave,
            $nombres,
            $firma,
        );

        return $encabezados;
    }
}
