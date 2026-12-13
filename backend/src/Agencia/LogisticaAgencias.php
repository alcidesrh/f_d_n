<?php

declare(strict_types=1);

namespace App\Agencia;

use App\Acceso\Autorizacion;
use App\Acceso\Capacidad;
use App\Acceso\Concesion;
use App\Entity\Usuario;
use Symfony\Contracts\Service\ResetInterface;

/**
 * Quién es contacto de las agencias en el chat (ADR-086): quien tiene
 * `agencia.logistica` por un rol que la nombra (el de sistema, que tiene
 * todo, no cuenta) y no es de una agencia. Se calcula una vez por petición
 * con `Autorizacion::deTodos()`, como `App\Piloto\AtencionPilotos`.
 */
final class LogisticaAgencias implements ResetInterface
{
    /** @var array<int, true>|null ids de usuario */
    private ?array $ids = null;

    public function __construct(private readonly Autorizacion $autorizacion) {}

    public function atiende(Usuario $usuario): bool
    {
        return $usuario->getAgencia() === null && isset($this->ids()[(int) $usuario->getId()]);
    }

    public function reset(): void
    {
        $this->ids = null;
    }

    /** @return array<int, true> */
    private function ids(): array
    {
        if ($this->ids !== null) {
            return $this->ids;
        }
        $ids = [];
        foreach ($this->autorizacion->deTodos() as $id => $fila) {
            foreach ($fila['permisos']->concesiones() as $c) {
                /** @var Concesion $c */
                if (!$c->sistema && in_array(Capacidad::AGENCIA_LOGISTICA->value, $c->capacidades, true)) {
                    $ids[(int) $id] = true;
                    break;
                }
            }
        }

        return $this->ids = $ids;
    }
}
