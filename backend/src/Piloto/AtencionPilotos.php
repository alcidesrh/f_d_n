<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Acceso\Alcance;
use App\Acceso\Autorizacion;
use App\Acceso\Capacidad;
use App\Acceso\Concesion;
use App\Acceso\Ubicacion;
use App\Entity\Usuario;
use Symfony\Contracts\Service\ResetInterface;

/**
 * Quién atiende a los pilotos (ADR-085): los que tienen `piloto.logistica`
 * (contactos del piloto en el chat) o `piloto.administracion` (escriben en el
 * grupo de pilotos de la empresa), y dónde, por un rol que la nombra (el de
 * sistema, que tiene todo, no cuenta). Se calcula una vez por petición con
 * `Autorizacion::deTodos()`.
 */
final class AtencionPilotos implements ResetInterface
{
    /** @var array<string, array<int, array{usuario: Usuario, alcance: Alcance}>>|null */
    private ?array $porCapacidad = null;

    public function __construct(private readonly Autorizacion $autorizacion) {}

    /** Dónde atiende `$usuario` a los pilotos en el chat; null = en ninguna parte. */
    public function logistica(Usuario $usuario): ?Alcance
    {
        return $this->tabla()[Capacidad::PILOTO_LOGISTICA->value][(int) $usuario->getId()]['alcance'] ?? null;
    }

    /**
     * Los usuarios activos con `$capacidad` sobre `$empresa`.
     *
     * @return list<Usuario>
     */
    public function de(Capacidad $capacidad, int $empresa): array
    {
        $donde = Ubicacion::empresa($empresa);

        return array_values(array_map(
            static fn(array $f) => $f['usuario'],
            array_filter($this->tabla()[$capacidad->value] ?? [], static fn(array $f) => $f['alcance']->contiene($donde)),
        ));
    }

    public function reset(): void
    {
        $this->porCapacidad = null;
    }

    /** Recalcula también los accesos (tras cambiarlos en la misma petición). */
    public function olvidar(): void
    {
        $this->porCapacidad = null;
        $this->autorizacion->olvidar();
    }

    /** @return array<string, array<int, array{usuario: Usuario, alcance: Alcance}>> */
    private function tabla(): array
    {
        if ($this->porCapacidad !== null) {
            return $this->porCapacidad;
        }
        $tabla = [Capacidad::PILOTO_LOGISTICA->value => [], Capacidad::PILOTO_ADMINISTRACION->value => []];
        foreach ($this->autorizacion->deTodos() as $id => $fila) {
            if ($fila['usuario']->esPiloto()) {
                continue;
            }
            foreach (array_keys($tabla) as $cap) {
                // Por un rol que la nombra: el de sistema no pone a nadie a atender pilotos.
                $alcance = new Alcance(array_values(array_map(
                    static fn(Concesion $c) => $c->ambito,
                    array_filter($fila['permisos']->concesiones(), static fn(Concesion $c) => !$c->sistema && in_array($cap, $c->capacidades, true)),
                )));
                if (!$alcance->vacio()) {
                    $tabla[$cap][$id] = ['usuario' => $fila['usuario'], 'alcance' => $alcance];
                }
            }
        }

        return $this->porCapacidad = $tabla;
    }
}
