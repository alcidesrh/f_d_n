<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Entity\Asignacion;
use App\Entity\Empresa;
use App\Entity\Piloto;
use App\Entity\Role;
use App\Entity\Usuario;
use Doctrine\Bundle\DoctrineBundle\Attribute\AsDoctrineListener;
use Doctrine\ORM\Event\OnFlushEventArgs;
use Doctrine\ORM\Events;
use Psr\Log\LoggerInterface;
use Symfony\Component\Console\ConsoleEvents;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Messenger\Event\WorkerMessageHandledEvent;
use Symfony\Contracts\Service\ResetInterface;

/**
 * Pone al día los grupos de pilotos (ADR-085) al terminar la petición, el
 * comando o el mensaje en que cambió algo que decide quién está: un usuario
 * (su piloto, si está activo), un piloto (su empresa), una asignación de
 * accesos, un rol o el nombre de una empresa. Un fallo aquí no rompe nada: se
 * registra (y `app:pilotos:grupos` lo arregla).
 */
#[AsDoctrineListener(event: Events::onFlush)]
final class VigiaGrupoPilotos implements ResetInterface
{
    private bool $pendiente = false;

    public function __construct(
        private readonly GrupoPilotos $grupos,
        private readonly LoggerInterface $logger,
    ) {}

    public function onFlush(OnFlushEventArgs $args): void
    {
        if ($this->pendiente) {
            return;
        }
        $uow = $args->getObjectManager()->getUnitOfWork();
        foreach ([...$uow->getScheduledEntityInsertions(), ...$uow->getScheduledEntityDeletions()] as $e) {
            if ($e instanceof Asignacion || $e instanceof Role || ($e instanceof Usuario && $e->esPiloto())) {
                $this->pendiente = true;

                return;
            }
        }
        foreach ($uow->getScheduledEntityUpdates() as $e) {
            $cambios = array_keys($uow->getEntityChangeSet($e));
            if (
                $e instanceof Asignacion || ($e instanceof Role && in_array('capacidades', $cambios, true))
                || ($e instanceof Usuario && array_intersect($cambios, ['piloto', 'activo']) !== [])
                || ($e instanceof Piloto && in_array('empresa', $cambios, true))
                || ($e instanceof Empresa && array_intersect($cambios, ['nombre', 'alias']) !== [])
            ) {
                $this->pendiente = true;

                return;
            }
        }
    }

    #[AsEventListener(KernelEvents::TERMINATE)]
    #[AsEventListener(ConsoleEvents::TERMINATE)]
    #[AsEventListener(WorkerMessageHandledEvent::class)]
    public function alTerminar(): void
    {
        if (!$this->pendiente) {
            return;
        }
        $this->pendiente = false;
        try {
            $this->grupos->sincronizarTodos();
        } catch (\Throwable $e) {
            $this->logger->error('No se pudieron poner al día los grupos de pilotos: {error}', ['error' => $e->getMessage(), 'exception' => $e]);
        }
    }

    public function reset(): void
    {
        $this->pendiente = false;
    }
}
