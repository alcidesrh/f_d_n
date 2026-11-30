<?php

declare(strict_types=1);

namespace App\Venta\Pago\Transacciones;

use App\Excepcion\ParametroInvalido;
use App\Http\Parametros;

/**
 * Qué buscar en la pasarela (ADR-075): el comercio de una empresa, un rango
 * de días (uno por defecto; 180 como máximo, como el Business Center) y, si
 * vienen, la referencia o el id de la transacción, el correo del cliente,
 * los últimos 4 dígitos y el monto.
 */
final readonly class BusquedaTransacciones
{
    /** Lo que deja el Business Center. Cybersource tarda unos 10 s por página en 180 días. */
    public const MAXIMO_DIAS = 180;
    public const POR_PAGINA = 25;

    public function __construct(
        public int $empresa,
        /** Primer día, a medianoche (hora de Guatemala). */
        public \DateTimeImmutable $desde,
        /** Último día, incluido. */
        public \DateTimeImmutable $hasta,
        /** Token de la compra o de la modificación, o el id de la transacción. */
        public ?string $referencia = null,
        public ?string $ultimos4 = null,
        public ?int $centavos = null,
        public int $pagina = 1,
        /** Correo del cliente (el de facturación), en minúsculas: Cybersource lo busca exacto, sin comodines. */
        public ?string $correo = null,
    ) {}

    /**
     * `?empresa=&desde=&hasta=&referencia=&correo=&tarjeta=&monto=&pagina=`;
     * sin fechas, hoy.
     *
     * @param array<string, mixed> $q
     *
     * @throws ParametroInvalido
     */
    public static function desdeQuery(array $q, \DateTimeImmutable $hoy): self
    {
        $empresa = Parametros::entero($q["empresa"] ?? null, "la empresa") ?? throw new ParametroInvalido("Elija la empresa.");
        $hoy = $hoy->setTime(0, 0);
        $desde = Parametros::dia($q["desde"] ?? null, "la fecha inicial") ?? $hoy;
        $hasta = Parametros::dia($q["hasta"] ?? null, "la fecha final") ?? max($desde, $hoy);
        if ($hasta < $desde) {
            throw new ParametroInvalido("La fecha final es anterior a la inicial.", "fecha_invalida");
        }
        if ((int) $desde->diff($hasta)->days >= self::MAXIMO_DIAS) {
            throw new ParametroInvalido(sprintf("Busque en %d días o menos.", self::MAXIMO_DIAS), "rango_largo");
        }
        $correo = Parametros::texto($q["correo"] ?? null);
        if ($correo !== null && (mb_strlen($correo) > 254 || preg_match('/["\\\\\s]/', $correo) || filter_var($correo, FILTER_VALIDATE_EMAIL) === false)) {
            throw new ParametroInvalido("El correo no es válido.");
        }

        $referencia = Parametros::texto($q["referencia"] ?? null);
        if ($referencia !== null && !preg_match('/^[A-Za-z0-9_-]{3,64}$/', $referencia)) {
            throw new ParametroInvalido("La referencia solo puede tener letras, números y guiones.");
        }
        $ultimos4 = Parametros::texto($q["tarjeta"] ?? null);
        if ($ultimos4 !== null && !preg_match('/^\d{4}$/', $ultimos4)) {
            throw new ParametroInvalido("Indique los últimos 4 dígitos de la tarjeta.");
        }
        $monto = Parametros::texto($q["monto"] ?? null);
        if ($monto !== null && !preg_match('/^\d{1,7}(\.\d{1,2})?$/', $monto)) {
            throw new ParametroInvalido("El monto no es válido.");
        }

        return new self(
            $empresa,
            $desde,
            $hasta,
            $referencia,
            $ultimos4,
            $monto !== null ? (int) round((float) $monto * 100) : null,
            max(1, (int) Parametros::entero($q["pagina"] ?? null, "la página")),
            $correo !== null ? mb_strtolower($correo) : null,
        );
    }

    /** Un id de transacción de Cybersource (solo dígitos, largo), no un token nuestro. */
    public function esIdTransaccion(): bool
    {
        return $this->referencia !== null && preg_match('/^\d{16,30}$/', $this->referencia) === 1;
    }

    /** El instante en que termina el rango (medianoche del día siguiente). */
    public function fin(): \DateTimeImmutable
    {
        return $this->hasta->modify("+1 day");
    }
}
