<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Acceso\Administracion\AccesoRechazado;
use App\Acceso\Autorizacion;
use App\Acceso\Capacidad;
use App\Acceso\Ubicacion;
use App\Chat\Conversaciones;
use App\Entity\Empresa;
use App\Entity\Piloto;
use App\Entity\Salida;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Lo que la app del piloto y su gestión piden al servidor (ADR-085): el
 * calendario del piloto, los pilotos que uno atiende y los avisos a mano.
 */
final class AppPiloto
{
    public const MAX_DIAS = 62;
    public const MAX_AVISO = 2000;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Autorizacion $autorizacion,
        private readonly Conversaciones $chat,
    ) {}

    /**
     * Las salidas en que va `$yo` (de piloto o copiloto del bus asignado)
     * entre `$desde` y `$hasta`, días incluidos (hora de Guatemala).
     *
     * @return list<array<string, mixed>>
     */
    public function salidas(Usuario $yo, string $desde, string $hasta): array
    {
        $piloto = $yo->getPiloto();
        if ($piloto === null) {
            throw AccesoRechazado::permiso('Su usuario no es de piloto.');
        }
        $zona = new \DateTimeZone('America/Guatemala');
        $inicio = \DateTime::createFromFormat('!Y-m-d', $desde, $zona);
        $fin = \DateTime::createFromFormat('!Y-m-d', $hasta, $zona);
        if ($inicio === false || $fin === false || $fin < $inicio) {
            throw new AccesoRechazado('Indique las fechas como AAAA-MM-DD, la segunda no antes que la primera.', 'fechas_invalidas', 400);
        }
        if ($inicio->diff($fin)->days > self::MAX_DIAS) {
            throw new AccesoRechazado(sprintf('Pida a lo sumo %d días.', self::MAX_DIAS), 'fechas_invalidas', 400);
        }
        $fin->modify('+1 day');

        /** @var list<Salida> $salidas */
        $salidas = $this->em->createQuery(
            // Origen y destino de la ruta salen de sus paradas (`Ruta::getOrigen()`), no son relaciones.
            "SELECT s, b, r FROM App\Entity\Salida s JOIN s.bus b LEFT JOIN s.ruta r
             WHERE (b.piloto = :p OR b.copiloto = :p) AND s.fecha >= :desde AND s.fecha < :hasta ORDER BY s.fecha",
        )->setParameter('p', $piloto)->setParameter('desde', $inicio)->setParameter('hasta', $fin)->getResult();

        return array_map(static function (Salida $s) use ($piloto): array {
            $bus = $s->getBus();

            return [
                'id' => (int) $s->getId(),
                'fecha' => $s->getFecha()?->format(\DateTimeInterface::ATOM),
                'origen' => $s->getRuta()?->getOrigen()?->getNombre(),
                'destino' => $s->getRuta()?->getDestino()?->getNombre(),
                'bus' => $bus?->getCodigo(),
                'estado' => $s->getEstado()->value,
                'copiloto' => $bus?->getPiloto()?->getId() !== $piloto->getId(),
            ];
        }, $salidas);
    }

    /**
     * Las empresas donde `$yo` ve, atiende o avisa a pilotos, con sus pilotos
     * y la cuenta de cada uno (para la pantalla de gestión).
     *
     * @return list<array<string, mixed>>
     */
    public function gestion(): array
    {
        $permisos = $this->autorizacion->permisos();
        $empresas = [];
        foreach ($this->em->getRepository(Empresa::class)->findBy([], ['id' => 'ASC']) as $e) {
            $donde = Ubicacion::empresa((int) $e->getId());
            $ver = $permisos->puede('piloto.ver', $donde);
            $avisar = $this->puedeAvisar((int) $e->getId());
            if ($ver || $avisar) {
                $empresas[(int) $e->getId()] = [
                    'id' => (int) $e->getId(),
                    'nombre' => $e->getNombreCorto() ?? $e->getNombre(),
                    'editar' => $permisos->puede('piloto.editar', $donde),
                    'avisar' => $avisar,
                    'pilotos' => [],
                ];
            }
        }
        if ($empresas === []) {
            return [];
        }
        $filas = $this->em->createQuery(
            "SELECT p, u FROM App\Entity\Piloto p LEFT JOIN App\Entity\Usuario u WITH u.piloto = p
             WHERE p.empresa IN (:empresas) ORDER BY p.nombre, p.apellido",
        )->setParameter('empresas', array_keys($empresas))->getResult();
        $piloto = null;
        foreach ($filas as $f) {
            if ($f instanceof Piloto) {
                $piloto = $f;
                $empresas[(int) $f->getEmpresa()?->getId()]['pilotos'][(int) $f->getId()] = self::fila($f, null);
            } elseif ($f instanceof Usuario && $piloto !== null) {
                $empresas[(int) $piloto->getEmpresa()?->getId()]['pilotos'][(int) $piloto->getId()] = self::fila($piloto, $f);
            }
        }

        return array_values(array_map(static function (array $e): array {
            $e['pilotos'] = array_values($e['pilotos']);

            return $e;
        }, $empresas));
    }

    /**
     * Manda un aviso a mano a pilotos de `$empresa` (todos, o los usuarios de
     * `$usuarios`), por su canal del sistema y al teléfono. Sin respuesta.
     *
     * @param list<int>|null $usuarios null = todos los de la empresa
     *
     * @return int a cuántos
     */
    public function avisar(Usuario $yo, int $empresa, ?array $usuarios, string $texto): int
    {
        if (!$this->puedeAvisar($empresa)) {
            throw AccesoRechazado::permiso('No puede avisar a los pilotos de esa empresa.');
        }
        $texto = trim($texto);
        if ($texto === '') {
            throw new AccesoRechazado('Escriba el aviso.', 'aviso_vacio');
        }
        if (mb_strlen($texto) > self::MAX_AVISO) {
            throw new AccesoRechazado(sprintf('El aviso pasa de %d caracteres.', self::MAX_AVISO), 'aviso_largo');
        }
        $qb = $this->em->createQueryBuilder()->select('u')->from(Usuario::class, 'u')->join('u.piloto', 'p')
            ->where('p.empresa = :empresa')->andWhere('u.activo = true')->setParameter('empresa', $empresa);
        if ($usuarios !== null) {
            $usuarios = array_values(array_unique(array_map('intval', $usuarios)));
            if ($usuarios === []) {
                throw new AccesoRechazado('Elija al menos un piloto.', 'sin_destinatarios');
            }
            $qb->andWhere('u.id IN (:ids)')->setParameter('ids', $usuarios);
        }
        /** @var list<Usuario> $destino */
        $destino = $qb->getQuery()->getResult();
        if ($destino === []) {
            throw new AccesoRechazado('Ninguno de esos pilotos tiene cuenta activa en esa empresa.', 'sin_destinatarios');
        }
        $autor = trim(($yo->getNombre() ?? '') . ' ' . ($yo->getApellido() ?? ''));
        $this->chat->avisarSistema($destino, sprintf("Aviso de %s:\n%s", $autor !== '' ? $autor : $yo->getUsername(), $texto));

        return count($destino);
    }

    private function puedeAvisar(int $empresa): bool
    {
        $donde = Ubicacion::empresa($empresa);

        return $this->autorizacion->puede(Capacidad::PILOTO_LOGISTICA, $donde) || $this->autorizacion->puede(Capacidad::PILOTO_ADMINISTRACION, $donde);
    }

    /** @return array<string, mixed> */
    private static function fila(Piloto $p, ?Usuario $u): array
    {
        return [
            'id' => (int) $p->getId(),
            'nombre' => trim(($p->getNombre() ?? '') . ' ' . ($p->getApellido() ?? '')),
            'codigo' => $p->getCodigo(),
            'cuenta' => $u === null ? null : ['id' => (int) $u->getId(), 'username' => $u->getUsername(), 'activo' => $u->isActivo()],
        ];
    }
}
