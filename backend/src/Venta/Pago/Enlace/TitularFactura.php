<?php

declare(strict_types=1);

namespace App\Venta\Pago\Enlace;

use App\Venta\Comprador;
use App\Venta\Excepcion\VentaRechazada;
use App\Venta\Facturacion\Facturador;

/**
 * A nombre de quién sale la factura de un enlace de cobro (ADR-077): por
 * defecto consumidor final (CF), como al vender un boleto. Se guarda solo
 * en el enlace, no como `Cliente`.
 */
final readonly class TitularFactura
{
    public const NOMBRE_CF = "Consumidor final";

    private function __construct(
        public string $nit,
        public string $nombre,
        public ?string $correo,
    ) {}

    public static function consumidorFinal(): self
    {
        return new self("CF", self::NOMBRE_CF, null);
    }

    /**
     * `{ nit, nombre, correo }`; sin NIT es CF.
     *
     * @param array<string, mixed> $datos
     *
     * @throws VentaRechazada
     */
    public static function desdeArray(array $datos): self
    {
        $texto = static fn(string $campo, int $max) => ($v = trim((string) ($datos[$campo] ?? ""))) !== "" ? mb_substr($v, 0, $max) : null;
        $nit = Facturador::normalizarNit($texto("nit", 20));
        if ($nit !== "CF" && !Comprador::nitValido($nit)) {
            throw new VentaRechazada("El NIT no es válido (dígito verificador). Si no tiene, use CF.", "factura_nit");
        }
        $correo = $texto("correo", 180);
        if ($correo !== null && filter_var($correo, FILTER_VALIDATE_EMAIL) === false) {
            throw new VentaRechazada("El correo del titular de la factura no es válido.", "factura_correo");
        }
        $nombre = $texto("nombre", 255);
        if ($nombre === null && $nit !== "CF") {
            throw new VentaRechazada("Indique el nombre del titular de la factura.", "factura_nombre");
        }

        return new self($nit, $nombre ?? self::NOMBRE_CF, $correo !== null ? mb_strtolower($correo) : null);
    }

    /** El mismo titular con el nombre que registra la SAT para su NIT. */
    public function conNombre(string $nombre): self
    {
        return new self($this->nit, mb_substr($nombre, 0, 255), $this->correo);
    }

    /** @return array{nit: string, nombre: string, correo: ?string} */
    public function toArray(): array
    {
        return ["nit" => $this->nit, "nombre" => $this->nombre, "correo" => $this->correo];
    }
}
