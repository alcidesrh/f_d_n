<?php

declare(strict_types=1);

namespace App\Agencia;

use App\Entity\Agencia;
use App\Entity\BoletoAsiento;
use App\Entity\BoletoVenta;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Ruta;
use App\Entity\Usuario;
use App\Venta\Mensaje\EnviarBoletoPorCorreo;
use Doctrine\ORM\EntityManagerInterface;
use Psr\Clock\ClockInterface;
use Symfony\Component\Messenger\MessageBusInterface;

/**
 * Lo que la app de agencias (ADR-086) suma a la venta de siempre
 * (`/api/venta/*`): las rutas en que vende la agencia, sus ventas del día y
 * mandar un boleto a un correo. Todo sobre la agencia del usuario con sesión;
 * un usuario sin agencia no tiene nada aquí.
 */
final class AppAgencia
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly MessageBusInterface $bus,
        private readonly ClockInterface $reloj,
    ) {}

    /**
     * Las rutas activas y cuáles eligió la agencia. `elegidas` vacío la
     * primera vez: la app pide elegirlas antes de vender.
     *
     * @return array{elegidas: list<int>, rutas: list<array<string, mixed>>}
     */
    public function rutas(Usuario $yo): array
    {
        $agencia = $this->agenciaDe($yo);
        $rutas = $this->em->getRepository(Ruta::class)->findBy(['activo' => true], ['nombre' => 'ASC']);

        return [
            'elegidas' => array_values(array_map(static fn(Ruta $r) => (int) $r->getId(), $agencia->getRutas()->filter(static fn(Ruta $r) => $r->isActivo())->toArray())),
            'rutas' => array_map(self::ruta(...), $rutas),
        ];
    }

    /**
     * Cambia las rutas de la agencia (todas a la vez). Al menos una.
     *
     * @param mixed $ids lista de ids de ruta
     *
     * @return list<int> las que quedaron
     */
    public function elegirRutas(Usuario $yo, mixed $ids): array
    {
        $agencia = $this->agenciaDe($yo);
        if (!is_array($ids) || $ids === [] || count($ids) > 500) {
            throw new AppAgenciaRechazada('Elija al menos una ruta.', 'rutas_vacias');
        }
        $ids = array_values(array_unique(array_map(static fn($id) => is_numeric($id) ? (int) $id : 0, $ids)));
        $rutas = $this->em->getRepository(Ruta::class)->findBy(['id' => $ids, 'activo' => true]);
        if (count($rutas) !== count($ids)) {
            throw new AppAgenciaRechazada('Alguna de las rutas no existe o no está activa.', 'ruta_invalida');
        }
        $agencia->setRutas($rutas);
        $this->em->flush();

        return array_map(static fn(Ruta $r) => (int) $r->getId(), $rutas);
    }

    /**
     * Las ventas de la agencia en un día (por cuándo se hicieron), las últimas
     * primero; con `$ruta`, solo las de salidas de esa ruta, y con `$usuario`,
     * las que hizo ese usuario. `usuarios`: los de la agencia, para el filtro.
     *
     * @return array{fecha: string, ventas: list<array<string, mixed>>, usuarios: list<array{id: int, username: string}>}
     */
    public function ventas(Usuario $yo, string $fecha, ?int $ruta = null, ?int $usuario = null): array
    {
        $agencia = $this->agenciaDe($yo);
        $dia = $fecha === '' ? $this->reloj->now()->setTime(0, 0) : \DateTimeImmutable::createFromFormat('!Y-m-d', $fecha);
        if ($dia === false) {
            throw new AppAgenciaRechazada('Fecha inválida (AAAA-MM-DD).', 'fecha_invalida');
        }

        $qb = $this->em->createQueryBuilder()
            ->select('v', 'a', 's', 'r', 't', 'o', 'd', 'u')
            ->from(BoletoVenta::class, 'v')
            ->join('v.asientos', 'a')
            ->join('a.salida', 's')
            ->join('s.ruta', 'r')
            ->leftJoin('a.trayecto', 't')
            ->leftJoin('t.origen', 'o')
            ->leftJoin('t.destino', 'd')
            ->leftJoin('v.usuario', 'u')
            ->where('v.agencia = :agencia')
            ->andWhere('v.createdAt >= :desde AND v.createdAt < :hasta')
            ->setParameter('agencia', $agencia)
            ->setParameter('desde', \DateTime::createFromImmutable($dia))
            ->setParameter('hasta', \DateTime::createFromImmutable($dia->modify('+1 day')))
            ->orderBy('v.createdAt', 'DESC')
            ->addOrderBy('v.id', 'DESC');
        if ($ruta !== null) {
            $qb->andWhere('r.id = :ruta')->setParameter('ruta', $ruta);
        }
        if ($usuario !== null) {
            $qb->andWhere('u.id = :usuario')->setParameter('usuario', $usuario);
        }

        /** @var list<BoletoVenta> $ventas */
        $ventas = $qb->getQuery()->getResult();
        $usuarios = $this->em->getRepository(Usuario::class)->findBy(['agencia' => $agencia], ['username' => 'ASC']);

        return [
            'fecha' => $dia->format('Y-m-d'),
            'ventas' => array_values(array_filter(array_map(self::venta(...), $ventas))),
            'usuarios' => array_values(array_map(
                static fn(Usuario $u) => ['id' => (int) $u->getId(), 'username' => $u->getUsername()],
                array_filter($usuarios, static fn(Usuario $u) => $u->isActivo()),
            )),
        ];
    }

    /**
     * Manda el boleto de una venta de la agencia a `$correo` (lo hace el
     * worker). `$otras`: ventas que van en el mismo correo y PDF (el regreso
     * de una venta de ida y vuelta), también de la agencia.
     */
    public function enviar(Usuario $yo, int $ventaId, mixed $correo, mixed $otras = []): string
    {
        $agencia = $this->agenciaDe($yo);
        $otras = is_array($otras) ? array_values(array_unique(array_map(static fn($id) => is_numeric($id) ? (int) $id : 0, $otras))) : [];
        if (count($otras) > 3) {
            throw new AppAgenciaRechazada('Demasiadas ventas en un correo.', 'demasiadas');
        }
        foreach ([$ventaId, ...$otras] as $id) {
            $venta = $this->em->find(BoletoVenta::class, $id);
            if ($venta === null || $venta->getAgencia()?->getId() !== $agencia->getId()) {
                throw new AppAgenciaRechazada('La venta no existe o no es de su agencia.', 'no_encontrada', 404);
            }
        }
        $correo = trim(is_string($correo) ? $correo : '');
        if (filter_var($correo, FILTER_VALIDATE_EMAIL) === false) {
            throw new AppAgenciaRechazada('Escriba un correo válido.', 'correo_invalido');
        }
        $this->bus->dispatch(new EnviarBoletoPorCorreo($ventaId, array_values(array_diff($otras, [$ventaId])), $correo));

        return $correo;
    }

    private function agenciaDe(Usuario $yo): Agencia
    {
        return $yo->getAgencia() ?? throw new AppAgenciaRechazada('Su usuario no es de una agencia.', 'sin_agencia', 403);
    }

    /** @return array<string, mixed> */
    private static function ruta(Ruta $r): array
    {
        $o = $r->getOrigen();
        $d = $r->getDestino();

        return [
            'id' => (int) $r->getId(),
            'nombre' => $r->getNombre(),
            'siglas' => Siglas::par($o?->getAlias(), $o?->getNombre(), $d?->getAlias(), $d?->getNombre()),
            'origen' => ['id' => $o?->getId(), 'nombre' => $o?->getNombre()],
            'destino' => ['id' => $d?->getId(), 'nombre' => $d?->getNombre()],
        ];
    }

    /** @return array<string, mixed>|null */
    private static function venta(BoletoVenta $v): ?array
    {
        $boletos = $v->getAsientos()->toArray();
        if ($boletos === []) {
            return null;
        }
        $vivos = array_filter($boletos, static fn(BoletoAsiento $b) => !in_array($b->getEstado()->value, EstadoBoletoAsiento::liberanAsiento(), true));
        $primero = $boletos[0];
        $salida = $primero->getSalida();
        $t = $primero->getTrayecto();
        $ruta = $salida?->getRuta();

        return [
            'id' => (int) $v->getId(),
            'creada' => $v->getCreatedAt()?->format(DATE_ATOM),
            'salida' => $salida?->getFecha()?->format(DATE_ATOM),
            'ruta' => [
                'id' => $ruta?->getId(),
                'siglas' => $t !== null
                    ? Siglas::par($t->getOrigen()?->getAlias(), $t->getOrigen()?->getNombre(), $t->getDestino()?->getAlias(), $t->getDestino()?->getNombre())
                    : Siglas::par($ruta?->getOrigen()?->getAlias(), $ruta?->getOrigen()?->getNombre(), $ruta?->getDestino()?->getAlias(), $ruta?->getDestino()?->getNombre()),
            ],
            'asientos' => count($vivos),
            'anulada' => $vivos === [],
            'usuario' => $v->getUsuario() === null ? null : ['id' => (int) $v->getUsuario()->getId(), 'username' => $v->getUsuario()->getUsername()],
        ];
    }
}
