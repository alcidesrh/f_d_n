<?php

declare(strict_types=1);

namespace App\Venta\Pago;

use App\Entity\Enum\TipoDevolucion;

/**
 * Lo que respondió la pasarela al devolver un cobro: anulación o reembolso,
 * con el id de la transacción nueva si la aceptó.
 */
final readonly class Devolucion
{
    public function __construct(
        public TipoDevolucion $tipo,
        public bool $aprobada,
        public ?string $referencia = null,
        public ?string $mensaje = null,
    ) {}
}
