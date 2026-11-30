<?php

declare(strict_types=1);

namespace App\Venta\Pago\Cybersource;

use Psr\Clock\ClockInterface;
use Symfony\Contracts\HttpClient\HttpClientInterface;

/**
 * API REST de Cybersource con autenticación JWT (HS256 con la llave secreta
 * compartida del comercio, ADR-075), igual que el SDK oficial con
 * `SHARED_SECRET`. La URL está en `ConfiguracionCybersource`:
 * https://apitest.cybersource.com (pruebas) o https://api.cybersource.com
 * (producción).
 */
final class ClienteCybersource
{
    /** Lo que aceptan los cobros, el detalle de una transacción y las devoluciones. */
    public const HAL = "application/hal+json;charset=utf-8";
    /** Lo que acepta la búsqueda de transacciones: con `hal+json` responde 406. */
    public const JSON = "application/json;charset=utf-8";

    public function __construct(
        private readonly HttpClientInterface $http,
        private readonly ClockInterface $reloj,
        private readonly AjustesCybersource $ajustes,
    ) {}

    /**
     * @param array<string, mixed> $cuerpo
     * @param int                  $maximo segundos que puede tardar la respuesta completa
     * @param string               $acepta `Accept`: cada ruta acepta solo uno (`HAL` o `JSON`)
     *
     * @return array{0: int, 1: array<string, mixed>} código HTTP y respuesta
     *
     * @throws \Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface sin respuesta
     */
    public function post(Comercio $comercio, string $ruta, array $cuerpo, int $maximo = 45, string $acepta = self::HAL): array
    {
        return $this->enviar($comercio, "POST", $ruta, json_encode($cuerpo, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), $maximo, $acepta);
    }

    /**
     * @return array{0: int, 1: array<string, mixed>} código HTTP y respuesta
     *
     * @throws \Symfony\Contracts\HttpClient\Exception\TransportExceptionInterface sin respuesta
     */
    public function get(Comercio $comercio, string $ruta, int $maximo = 45): array
    {
        return $this->enviar($comercio, "GET", $ruta, null, $maximo, self::HAL);
    }

    /** @return array{0: int, 1: array<string, mixed>} */
    private function enviar(Comercio $comercio, string $metodo, string $ruta, ?string $json, int $maximo, string $acepta): array
    {
        $url = $this->ajustes->actual()->getUrl();
        $host = (string) parse_url($url, PHP_URL_HOST);

        $respuesta = $this->http->request($metodo, rtrim($url, "/") . $ruta, [
            "headers" => [
                "Accept" => $acepta,
                ...($json !== null ? ["Content-Type" => "application/json;charset=utf-8"] : []),
                ...self::firmar($comercio, $host, $metodo, $ruta, $this->reloj->now()->getTimestamp(), self::uuid(), $json),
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
     * Encabezado de autenticación: un JWT firmado con HMAC-SHA256 y la llave
     * secreta compartida, sin el SDK. Vale dos minutos desde `$emitido`
     * (segundos Unix); `$jti` (UUID v4) es único por petición y `digest`
     * ata el cuerpo a la firma (va solo si hay cuerpo).
     *
     * @return array{Authorization: string}
     */
    public static function firmar(Comercio $comercio, string $host, string $metodo, string $ruta, int $emitido, string $jti, ?string $cuerpo): array
    {
        $reclamos = $cuerpo !== null ? ["digest" => base64_encode(hash("sha256", $cuerpo, true)), "digestAlgorithm" => "SHA-256"] : [];
        $reclamos += [
            "iat" => $emitido,
            "exp" => $emitido + 120,
            "request-method" => strtoupper($metodo),
            "request-host" => $host,
            "request-resource-path" => $ruta,
            "iss" => $comercio->id,
            "jti" => $jti,
            "v-c-jwt-version" => "2",
            "v-c-merchant-id" => $comercio->id,
        ];
        $partes = [
            self::base64url(json_encode(["alg" => "HS256", "typ" => "JWT", "kid" => $comercio->llave], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)),
            self::base64url(json_encode($reclamos, JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES)),
        ];
        $partes[] = self::base64url(hash_hmac("sha256", implode(".", $partes), (string) base64_decode($comercio->secreto, true), true));

        return ["Authorization" => "Bearer " . implode(".", $partes)];
    }

    private static function base64url(string $bytes): string
    {
        return rtrim(strtr(base64_encode($bytes), "+/", "-_"), "=");
    }

    private static function uuid(): string
    {
        $b = random_bytes(16);
        $b[6] = chr((ord($b[6]) & 0x0F) | 0x40);
        $b[8] = chr((ord($b[8]) & 0x3F) | 0x80);

        return vsprintf("%s%s-%s-%s-%s-%s%s%s", str_split(bin2hex($b), 4));
    }
}
