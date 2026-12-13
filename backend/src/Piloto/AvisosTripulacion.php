<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Chat\Conversaciones;
use App\Entity\Bus;
use App\Entity\Enum\EstadoSalida;
use App\Entity\Salida;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Log\LoggerInterface;
use Symfony\Component\Console\ConsoleEvents;
use Symfony\Component\EventDispatcher\Attribute\AsEventListener;
use Symfony\Component\HttpKernel\KernelEvents;
use Symfony\Component\Messenger\Event\WorkerMessageHandledEvent;

/**
 * Avisa a pilotos y copilotos lo que anotó `VigiaTripulacion` (ADR-085), al
 * terminar la petición, el comando o el mensaje: por su canal del sistema
 * del chat y por notificación del teléfono. Antes lo comprueba en la base
 * (lo que se revirtió no se avisa) y junta todo en un aviso por persona y
 * por tipo. Solo a usuarios activos ligados al piloto. Un fallo aquí no
 * rompe nada: se registra.
 */
final class AvisosTripulacion
{
    public function __construct(
        private readonly CambiosTripulacion $cambios,
        private readonly EntityManagerInterface $em,
        private readonly Conversaciones $chat,
        private readonly LoggerInterface $logger,
    ) {}

    #[AsEventListener(KernelEvents::TERMINATE)]
    #[AsEventListener(ConsoleEvents::TERMINATE)]
    #[AsEventListener(WorkerMessageHandledEvent::class)]
    public function avisar(): void
    {
        if (!$this->cambios->hay()) {
            return;
        }
        $c = $this->cambios->tomar();
        try {
            $this->enviar($this->porPersona($c));
        } catch (\Throwable $e) {
            $this->logger->error('No se pudo avisar a los pilotos de sus salidas: {error}', ['error' => $e->getMessage(), 'exception' => $e]);
        }
    }

    /**
     * Qué contarle a cada piloto, ya comprobado.
     *
     * @return array<int, array<string, array<int, array{descripcion: string, copiloto: bool, fecha: int}>>> piloto → tipo → salida → línea
     */
    public function porPersona(CambiosTripulacion $c): array
    {
        $avisos = [];
        $ahora = new \DateTime();
        $anotar = static function (int $piloto, string $tipo, int $salida, string $descripcion, bool $copiloto, int $fecha) use (&$avisos): void {
            $avisos[$piloto][$tipo][$salida] = ['descripcion' => $descripcion, 'copiloto' => $copiloto, 'fecha' => $fecha];
        };
        $porVenir = static fn(?Salida $s) => $s !== null && $s->getBus() !== null && $s->getEstado() === EstadoSalida::PROGRAMADA && $s->getFecha() !== null && $s->getFecha() >= $ahora;
        $enSalida = static function (Salida $s, string $tipo, ?array $solo = null) use ($anotar): void {
            $bus = $s->getBus();
            foreach (VigiaTripulacion::tripulacion($bus) as $p) {
                if ($solo === null || in_array($p, $solo, true)) {
                    $anotar($p, $tipo, (int) $s->getId(), TextosTripulacion::describir($s), $p === (int) $bus->getCopiloto()?->getId() && $p !== (int) $bus->getPiloto()?->getId(), (int) $s->getFecha()?->getTimestamp());
                }
            }
        };

        // Salidas con bus nuevo: quien va ahora, y quien iba y ya no.
        $ids = array_values(array_unique([...array_filter(array_map(static fn(Salida $s) => (int) $s->getId(), $c->nuevas)), ...array_keys($c->asignadas), ...array_keys($c->retiradas)]));
        $salidas = $ids === [] ? [] : $this->em->getRepository(Salida::class)->findBy(['id' => $ids]);
        foreach ($salidas as $s) {
            $id = (int) $s->getId();
            if (!$porVenir($s)) {
                continue;
            }
            $ahoraVan = VigiaTripulacion::tripulacion($s->getBus());
            $antes = $c->retiradas[$id] ?? [];
            // Si ya iba en el bus anterior, nada cambia para él.
            $enSalida($s, TextosTripulacion::ASIGNADA, array_values(array_diff($ahoraVan, $antes)));
            foreach (array_diff($antes, $ahoraVan) as $p) {
                $anotar($p, TextosTripulacion::RETIRADA, $id, TextosTripulacion::describir($s), false, (int) $s->getFecha()?->getTimestamp());
            }
        }

        // Buses con otra tripulación: sus salidas por venir.
        $buses = array_values(array_unique([...array_keys($c->busesNuevos), ...array_keys($c->busesDejados)]));
        foreach ($buses as $busId) {
            $bus = $this->em->find(Bus::class, $busId);
            if ($bus === null) {
                continue;
            }
            $ahoraVan = VigiaTripulacion::tripulacion($bus);
            $llegaron = array_values(array_intersect($c->busesNuevos[$busId] ?? [], $ahoraVan));
            $dejaron = array_values(array_diff($c->busesDejados[$busId] ?? [], $ahoraVan));
            if ($llegaron === [] && $dejaron === []) {
                continue;
            }
            $delBus = $this->em->createQuery('SELECT s FROM App\Entity\Salida s WHERE s.bus = :bus AND s.estado = :estado AND s.fecha >= :ahora ORDER BY s.fecha ASC')
                ->setParameter('bus', $bus)->setParameter('estado', EstadoSalida::PROGRAMADA)->setParameter('ahora', $ahora)
                ->getResult();
            foreach ($delBus as $s) {
                $enSalida($s, TextosTripulacion::ASIGNADA, $llegaron);
                foreach ($dejaron as $p) {
                    $anotar($p, TextosTripulacion::RETIRADA, (int) $s->getId(), TextosTripulacion::describir($s), false, (int) $s->getFecha()?->getTimestamp());
                }
            }
        }

        // Anuladas: si siguen anuladas. Borradas: si ya no están.
        if ($c->anuladas !== []) {
            $siguen = array_map(static fn(Salida $s) => (int) $s->getId(), $this->em->getRepository(Salida::class)->findBy(['id' => array_keys($c->anuladas), 'estado' => EstadoSalida::CANCELADA]));
            foreach ($siguen as $id) {
                foreach ($c->anuladas[$id]['pilotos'] as $p) {
                    $anotar($p, TextosTripulacion::ANULADA, $id, $c->anuladas[$id]['descripcion'], false, $c->anuladas[$id]['fecha']);
                }
            }
        }
        if ($c->eliminadas !== []) {
            $quedan = array_map(static fn(Salida $s) => (int) $s->getId(), $this->em->getRepository(Salida::class)->findBy(['id' => array_keys($c->eliminadas)]));
            foreach (array_diff(array_keys($c->eliminadas), $quedan) as $id) {
                foreach ($c->eliminadas[$id]['pilotos'] as $p) {
                    $anotar($p, TextosTripulacion::ELIMINADA, $id, $c->eliminadas[$id]['descripcion'], false, $c->eliminadas[$id]['fecha']);
                }
            }
        }

        return $avisos;
    }

    /** @param array<int, array<string, array<int, array{descripcion: string, copiloto: bool, fecha: int}>>> $avisos */
    private function enviar(array $avisos): void
    {
        if ($avisos === []) {
            return;
        }
        $usuarios = [];
        foreach ($this->em->getRepository(Usuario::class)->findBy(['piloto' => array_keys($avisos), 'activo' => true]) as $u) {
            $usuarios[(int) $u->getPiloto()?->getId()] = $u;
        }
        foreach ($avisos as $piloto => $porTipo) {
            $usuario = $usuarios[$piloto] ?? null;
            if ($usuario === null) {
                continue;
            }
            foreach ([TextosTripulacion::ASIGNADA, TextosTripulacion::RETIRADA, TextosTripulacion::ANULADA, TextosTripulacion::ELIMINADA] as $tipo) {
                $lineas = array_values($porTipo[$tipo] ?? []);
                if ($lineas === []) {
                    continue;
                }
                usort($lineas, static fn(array $a, array $b) => $a['fecha'] <=> $b['fecha']);
                $this->chat->avisarSistema([$usuario], TextosTripulacion::texto($tipo, $lineas));
            }
        }
    }
}
