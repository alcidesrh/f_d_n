<?php

declare(strict_types=1);

namespace App\Venta\Pago;

use App\Venta\Pago\Cybersource\AjustesCybersource;
use App\Venta\Pago\Cybersource\PasarelaCybersource;
use Money\Money;
use Symfony\Component\DependencyInjection\Attribute\Autowire;

/**
 * Elige la pasarela según `ConfiguracionCybersource::activo`: Cybersource
 * (real) o la simulada (por defecto; desarrollo y pruebas). Es el servicio que ve `PasarelaPago`
 * (`config/services.yaml`).
 *
 * En producción la simulada no existe: aprueba cualquier tarjeta válida sin
 * cobrar, así que con Cybersource apagado no se cobra nada (falla cerrado).
 * Para probar en el servidor de producción, Cybersource con la API de pruebas.
 */
final class PasarelaActiva implements PasarelaPago
{
    public function __construct(
        private readonly AjustesCybersource $ajustes,
        private readonly PasarelaSimulada $simulada,
        private readonly PasarelaCybersource $cybersource,
        #[Autowire('%kernel.environment%')]
        private readonly string $entorno = 'dev',
    ) {}

    public function cobrar(SolicitudPago $solicitud, ?Continuacion $continuacion = null): ResultadoPago
    {
        return $this->activa()->cobrar($solicitud, $continuacion);
    }

    public function reembolsar(string $referenciaPasarela, Money $monto, int $empresaId): Devolucion
    {
        return $this->activa()->reembolsar($referenciaPasarela, $monto, $empresaId);
    }

    public function huella(int $empresaId, string $referencia): ?array
    {
        return $this->activa()->huella($empresaId, $referencia);
    }

    public function esSimulada(): bool
    {
        return !$this->ajustes->actual()->isActivo() && $this->entorno !== 'prod';
    }

    private function activa(): PasarelaPago
    {
        if ($this->ajustes->actual()->isActivo()) {
            return $this->cybersource;
        }
        if ($this->entorno === 'prod') {
            throw new \RuntimeException('La pasarela de pago no está activa (ConfiguracionCybersource): en producción no se usa la simulada.');
        }

        return $this->simulada;
    }
}
