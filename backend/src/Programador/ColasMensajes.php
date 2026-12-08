<?php

declare(strict_types=1);

namespace App\Programador;

use Doctrine\DBAL\Connection;
use Symfony\Component\DependencyInjection\Attribute\Autowire;
use Symfony\Component\Messenger\Envelope;
use Symfony\Component\Messenger\MessageBusInterface;
use Symfony\Component\Messenger\Stamp\ErrorDetailsStamp;
use Symfony\Component\Messenger\Stamp\RedeliveryStamp;
use Symfony\Component\Messenger\Stamp\SentToFailureTransportStamp;
use Symfony\Component\Messenger\Stamp\TransportMessageIdStamp;
use Symfony\Component\Messenger\Stamp\TransportNamesStamp;
use Symfony\Component\Messenger\Transport\Receiver\ListableReceiverInterface;
use Symfony\Component\Messenger\Transport\Receiver\ReceiverInterface;

/**
 * Las colas de Messenger vistas desde la administración (ADR-044): cuántos
 * mensajes esperan en cada una, los que agotaron sus reintentos (`failed`:
 * reintentar o descartar, como `messenger:failed:retry|remove`) y quitar de
 * la cola `tareas` lo que espera de una tarea (al detenerla).
 */
class ColasMensajes
{
    public function __construct(
        private readonly Connection $db,
        private readonly MessageBusInterface $bus,
        #[Autowire(service: 'messenger.transport.failed')] private readonly ReceiverInterface $fallidos,
        #[Autowire(service: 'messenger.transport.tareas')] private readonly ReceiverInterface $tareas,
    ) {}

    /**
     * @return list<array{cola: string, esperando: int, enProceso: int, masVieja: ?string}>
     */
    public function resumen(): array
    {
        $filas = $this->db->fetchAllAssociative(
            'SELECT queue_name, COUNT(*) FILTER (WHERE delivered_at IS NULL) AS esperando,
                    COUNT(*) FILTER (WHERE delivered_at IS NOT NULL) AS en_proceso, MIN(created_at) AS mas_vieja
               FROM messenger_messages GROUP BY queue_name',
        );
        $porCola = [];
        foreach ($filas as $f) {
            $porCola[(string) $f['queue_name']] = $f;
        }

        return array_map(static fn(string $cola) => [
            'cola' => $cola,
            'esperando' => (int) ($porCola[$cola]['esperando'] ?? 0),
            'enProceso' => (int) ($porCola[$cola]['en_proceso'] ?? 0),
            'masVieja' => isset($porCola[$cola]['mas_vieja']) ? (new \DateTimeImmutable((string) $porCola[$cola]['mas_vieja']))->format(DATE_ATOM) : null,
        ], ['default', Tarea::COLA_TAREAS, Tarea::COLA_PESADAS, 'failed']);
    }

    /**
     * @return list<array{id: string, clase: string, mensaje: string, error: ?string, claseError: ?string, colaOriginal: ?string, fallo: ?string, reintentos: int}>
     */
    public function listarFallidos(int $limite = 100): array
    {
        if (!$this->fallidos instanceof ListableReceiverInterface) {
            return [];
        }
        $lista = [];
        foreach ($this->fallidos->all($limite) as $envelope) {
            $lista[] = $this->describir($envelope);
        }

        return $lista;
    }

    /** Lo vuelve a poner en la cola de la que vino y lo quita de `failed`. */
    public function reintentar(string $id): bool
    {
        $envelope = $this->buscarFallido($id);
        if ($envelope === null) {
            return false;
        }
        $original = $envelope->last(SentToFailureTransportStamp::class)?->getOriginalReceiverName();
        $this->bus->dispatch($envelope->getMessage(), $original === null ? [] : [new TransportNamesStamp([$original])]);
        $this->fallidos->reject($envelope);

        return true;
    }

    public function descartar(string $id): bool
    {
        $envelope = $this->buscarFallido($id);
        if ($envelope === null) {
            return false;
        }
        $this->fallidos->reject($envelope);

        return true;
    }

    /** @return int cuántos se reintentaron o descartaron */
    public function todosLosFallidos(bool $reintentar): int
    {
        $n = 0;
        foreach ($this->listarFallidos(500) as $f) {
            $n += (int) ($reintentar ? $this->reintentar($f['id']) : $this->descartar($f['id']));
        }

        return $n;
    }

    /** Quita de la cola `tareas` lo que espera de esta tarea (no la corrida que ya está en marcha). */
    public function quitarDeLaCola(Tarea $tarea): int
    {
        if (!$this->tareas instanceof ListableReceiverInterface) {
            return 0;
        }
        $n = 0;
        foreach ($this->tareas->all(1000) as $envelope) {
            $mensaje = $envelope->getMessage();
            if ($mensaje instanceof MensajeDeTarea && $mensaje->tarea() === $tarea) {
                $this->tareas->reject($envelope);
                ++$n;
            }
        }

        return $n;
    }

    /** @return array<string, int> código de tarea → mensajes esperando en la cola `tareas` */
    public function esperandoPorTarea(): array
    {
        if (!$this->tareas instanceof ListableReceiverInterface) {
            return [];
        }
        $cuenta = [];
        try {
            foreach ($this->tareas->all(1000) as $envelope) {
                $mensaje = $envelope->getMessage();
                if ($mensaje instanceof MensajeDeTarea) {
                    $cuenta[$mensaje->tarea()->value] = ($cuenta[$mensaje->tarea()->value] ?? 0) + 1;
                }
            }
        } catch (\Throwable) {
            // Un mensaje que ya no se puede leer (clase borrada) no deja sin pantalla.
        }

        return $cuenta;
    }

    private function buscarFallido(string $id): ?Envelope
    {
        return $this->fallidos instanceof ListableReceiverInterface ? $this->fallidos->find($id) : null;
    }

    /** @return array{id: string, clase: string, mensaje: string, error: ?string, claseError: ?string, colaOriginal: ?string, fallo: ?string, reintentos: int} */
    private function describir(Envelope $envelope): array
    {
        $mensaje = $envelope->getMessage();
        $error = $envelope->last(ErrorDetailsStamp::class);
        $fallo = $envelope->last(RedeliveryStamp::class)?->getRedeliveredAt();

        return [
            'id' => (string) $envelope->last(TransportMessageIdStamp::class)?->getId(),
            'clase' => $mensaje::class,
            'mensaje' => $mensaje instanceof MensajeDeTarea ? $mensaje->tarea()->nombre() : (new \ReflectionClass($mensaje))->getShortName(),
            'error' => $error === null ? null : mb_substr($error->getExceptionMessage(), 0, 2000),
            'claseError' => $error?->getExceptionClass(),
            'colaOriginal' => $envelope->last(SentToFailureTransportStamp::class)?->getOriginalReceiverName(),
            'fallo' => $fallo?->format(DATE_ATOM),
            'reintentos' => count($envelope->all(RedeliveryStamp::class)),
        ];
    }
}
