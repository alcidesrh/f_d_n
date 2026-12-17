<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Entity\Bus;
use App\Entity\Enum\EstadoSalida;
use App\Entity\Piloto;
use App\Entity\Salida;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\Event\OnFlushEventArgs;
use Doctrine\ORM\Events;

/**
 * Anota en cada flush lo que cambia para pilotos y copilotos (ADR-085),
 * venga de donde venga (gestión de salidas, programador, GraphQL, REST):
 *
 * - una salida programada y por venir que queda con un bus (nueva o con
 *   otro bus): su tripulación va en ella; la del bus anterior, ya no;
 * - una salida que se anula o se borra: se avisa a su tripulación;
 * - un bus con otro piloto o copiloto: el nuevo va en sus salidas por venir
 *   y el anterior ya no.
 *
 * Lo que trae la importación del legado (DBAL) no pasa por aquí.
 */
#[AsDoctrineListener(event: Events::onFlush)]
final class VigiaTripulacion
{
    public function __construct(private readonly CambiosTripulacion $cambios) {}

    public function onFlush(OnFlushEventArgs $args): void
    {
        $uow = $args->getObjectManager()->getUnitOfWork();
        $ahora = new \DateTime();

        foreach ($uow->getScheduledEntityInsertions() as $e) {
            if ($e instanceof Salida && $e->getBus() !== null && self::porVenir($e, $ahora)) {
                // Sin id hasta el INSERT: se toma al avisar (`AvisosTripulacion`).
                $this->cambios->nuevas[] = $e;
            }
        }

        foreach ($uow->getScheduledEntityUpdates() as $e) {
            $cambios = $uow->getEntityChangeSet($e);
            if ($e instanceof Salida) {
                $id = (int) $e->getId();
                if (isset($cambios['bus'])) {
                    $antes = $cambios['bus'][0];
                    if ($antes instanceof Bus && self::porVenir($e, $ahora)) {
                        $this->cambios->retiradas[$id] = self::tripulacion($antes);
                    }
                    if ($e->getBus() !== null && self::porVenir($e, $ahora)) {
                        $this->cambios->asignadas[$id] = true;
                    }
                }
                if (isset($cambios['estado']) && $e->getEstado() === EstadoSalida::CANCELADA) {
                    $bus = isset($cambios['bus']) && $cambios['bus'][0] instanceof Bus ? $cambios['bus'][0] : $e->getBus();
                    if ($bus !== null) {
                        $this->cambios->anuladas[$id] = self::resumen($e, self::tripulacion($bus));
                    }
                }
            } elseif ($e instanceof Bus) {
                foreach (['piloto', 'copiloto'] as $campo) {
                    if (!isset($cambios[$campo])) {
                        continue;
                    }
                    [$antes, $despues] = $cambios[$campo];
                    if ($antes instanceof Piloto) {
                        $this->cambios->busesDejados[(int) $e->getId()][] = (int) $antes->getId();
                    }
                    if ($despues instanceof Piloto) {
                        $this->cambios->busesNuevos[(int) $e->getId()][] = (int) $despues->getId();
                    }
                }
            }
        }

        foreach ($uow->getScheduledEntityDeletions() as $e) {
            if ($e instanceof Salida && $e->getBus() !== null && $e->getEstado() === EstadoSalida::PROGRAMADA && self::porVenir($e, $ahora)) {
                $this->cambios->eliminadas[(int) $e->getId()] = self::resumen($e, self::tripulacion($e->getBus()));
            }
        }
    }

    private static function porVenir(Salida $s, \DateTime $ahora): bool
    {
        return $s->getEstado() === EstadoSalida::PROGRAMADA && $s->getFecha() !== null && $s->getFecha() >= $ahora;
    }

    /** @return list<int> */
    public static function tripulacion(Bus $bus): array
    {
        return array_values(array_unique(array_filter([(int) $bus->getPiloto()?->getId(), (int) $bus->getCopiloto()?->getId()])));
    }

    /**
     * @param list<int> $pilotos
     * @return array{descripcion: string, fecha: int, pilotos: list<int>}
     */
    private static function resumen(Salida $s, array $pilotos): array
    {
        return ['descripcion' => TextosTripulacion::describir($s), 'fecha' => (int) $s->getFecha()?->getTimestamp(), 'pilotos' => $pilotos];
    }
}
