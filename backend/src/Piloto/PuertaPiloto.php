<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Acceso\Suplantacion\SuplantacionActual;
use App\Entity\Usuario;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpFoundation\JsonResponse;
use Symfony\Component\HttpFoundation\Response;
use Symfony\Component\HttpKernel\Event\RequestEvent;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Security\Core\Authentication\Token\Storage\TokenStorageInterface;

/**
 * Aplica `ReglasAccesoPiloto` a cada petición autenticada: al login (el
 * firewall ya validó la contraseña, el controlador aún no entregó el token)
 * y a cada petición con Bearer. Va después del firewall (prioridad 8).
 *
 * Un administrador que suplanta a un piloto lo hace desde el sistema web:
 * la suplantación no pasa por esta regla.
 */
final class PuertaPiloto
{
    public function __construct(
        private readonly TokenStorageInterface $tokens,
        private readonly SuplantacionActual $suplantacion,
    ) {}

    #[AsEventListener(KernelEvents::REQUEST, priority: 5)]
    public function __invoke(RequestEvent $event): void
    {
        if (!$event->isMainRequest()) {
            return;
        }
        // El firewall es perezoso: leer el token fuerza la autenticación por Bearer.
        $usuario = $this->tokens->getToken()?->getUser();
        if (!$usuario instanceof Usuario || $this->suplantacion->activa()) {
            return;
        }
        $motivo = ReglasAccesoPiloto::rechazo($usuario->esPiloto(), $event->getRequest()->headers->get('User-Agent'));
        if ($motivo !== null) {
            $event->setResponse(new JsonResponse(['error' => $motivo, 'codigo' => 'app_piloto'], Response::HTTP_FORBIDDEN));
        }
    }
}
