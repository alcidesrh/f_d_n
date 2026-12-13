<?php

declare(strict_types=1);

namespace App\Agencia;

use App\Acceso\Suplantacion\SuplantacionActual;
use App\Entity\Usuario;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;

/**
 * Aplica `ReglasAccesoAgencia` a cada petición autenticada (al login y a cada
 * petición con Bearer), después del firewall, como `App\Piloto\PuertaPiloto`.
 * La suplantación no pasa por esta regla.
 */
final class PuertaAgencia
{
    public function __construct(
        private readonly TokenStorageInterface $tokens,
        private readonly SuplantacionActual $suplantacion,
    ) {}

    #[AsEventListener(KernelEvents::REQUEST, priority: 5)]
    public function __invoke(RequestEvent $event): void
    {
        if (!$event->isMainRequest() || !ReglasAccesoAgencia::esAppAgencia($event->getRequest()->headers->get('User-Agent'))) {
            return;
        }
        // El firewall es perezoso: leer el token fuerza la autenticación por Bearer.
        $usuario = $this->tokens->getToken()?->getUser();
        if (!$usuario instanceof Usuario || $this->suplantacion->activa()) {
            return;
        }
        $motivo = ReglasAccesoAgencia::rechazo($usuario->getAgencia() !== null, $event->getRequest()->headers->get('User-Agent'));
        if ($motivo !== null) {
            $event->setResponse(new JsonResponse(['error' => $motivo, 'codigo' => 'app_agencia'], Response::HTTP_FORBIDDEN));
        }
    }
}
