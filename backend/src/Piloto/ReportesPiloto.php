<?php

declare(strict_types=1);

namespace App\Piloto;

use App\Afectacion\AfectacionRechazada;
use App\Afectacion\Afectaciones;
use App\Entity\Afectacion;
use App\Entity\Bus;
use App\Entity\Enum\PrioridadAfectacion;
use App\Entity\TipoAfectacion;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;

/**
 * «Reportar afectación» de la app del piloto (ADR-085): el piloto elige qué
 * pasa (el bus, algo externo o los pasajeros), lo detalla (las partes del
 * bus o un texto) y su urgencia. Cae sobre el bus que tiene asignado, en el
 * tipo `piloto_{tipo}` que atiende la logística de pilotos.
 */
final class ReportesPiloto
{
    public const TIPOS = ['bus', 'externa', 'pasajeros'];
    public const PARTES = [
        'Motor', 'Transmisión', 'Frenos', 'Suspensión', 'Dirección', 'Llantas',
        'Sistema eléctrico', 'Luces', 'Aire acondicionado', 'Puertas',
        'Carrocería y vidrios', 'Asientos', 'Baño', 'GPS y radio', 'Combustible', 'Otra',
    ];
    public const MAX_DETALLE = 2000;

    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Afectaciones $afectaciones,
    ) {}

    /**
     * `{ tipo: bus|externa|pasajeros, partes?: list<string>, descripcion?: string, urgencia: normal|grave|urgente }`.
     *
     * @param array<string, mixed> $datos
     */
    public function reportar(Usuario $yo, array $datos): Afectacion
    {
        $tipo = is_string($datos['tipo'] ?? null) ? $datos['tipo'] : '';
        if (!in_array($tipo, self::TIPOS, true)) {
            throw new AfectacionRechazada('Elija qué tipo de afectación es.', 'falta_tipo');
        }
        $urgencia = PrioridadAfectacion::tryFrom(is_string($datos['urgencia'] ?? null) ? $datos['urgencia'] : '');
        if ($urgencia === null) {
            throw new AfectacionRechazada('Elija la urgencia.', 'falta_urgencia');
        }
        $detalle = trim(is_string($datos['descripcion'] ?? null) ? $datos['descripcion'] : '');
        if (mb_strlen($detalle) > self::MAX_DETALLE) {
            throw new AfectacionRechazada(sprintf('La descripción admite hasta %d caracteres.', self::MAX_DETALLE), 'descripcion_larga');
        }
        $partes = [];
        if ($tipo === 'bus') {
            $partes = self::partes($datos['partes'] ?? null);
            if ($partes === []) {
                throw new AfectacionRechazada('Marque qué partes del bus están afectadas.', 'faltan_partes');
            }
            if (in_array('Otra', $partes, true) && $detalle === '') {
                throw new AfectacionRechazada('Describa la otra parte afectada.', 'falta_descripcion');
            }
        } elseif ($detalle === '') {
            throw new AfectacionRechazada('Describa la afectación.', 'falta_descripcion');
        }
        $bus = $this->busDe($yo);
        if ($bus === null) {
            throw new AfectacionRechazada('No tiene bus asignado: avise a logística por el chat.', 'sin_bus');
        }
        $t = $this->em->getRepository(TipoAfectacion::class)->findOneBy(['codigo' => 'piloto_' . $tipo]);
        if ($t === null || !$t->isActivo()) {
            throw new AfectacionRechazada('Ese tipo de afectación no está disponible: avise a logística por el chat.', 'tipo_inactivo');
        }

        return $this->afectaciones->reportarConUrgencia($yo, [
            'tipo' => $t->getId(),
            'bus' => $bus->getId(),
            'descripcion' => $detalle !== '' ? $detalle : 'Sin más detalle del piloto.',
        ], $urgencia, $partes);
    }

    /** El bus que conduce (de piloto o de copiloto); null si no tiene. */
    public function busDe(Usuario $yo): ?Bus
    {
        $piloto = $yo->getPiloto();
        if ($piloto === null) {
            return null;
        }
        $bus = $this->em->createQueryBuilder()->select('b')->from(Bus::class, 'b')
            ->where('b.piloto = :p OR b.copiloto = :p')
            ->setParameter('p', $piloto->getId())
            // Si figura en dos, el bus donde va de piloto.
            ->addSelect('CASE WHEN b.piloto = :p THEN 0 ELSE 1 END AS HIDDEN orden')
            ->orderBy('orden')->addOrderBy('b.id')
            ->setMaxResults(1)
            ->getQuery()->getOneOrNullResult();

        return $bus instanceof Bus ? $bus : null;
    }

    /** Las del catálogo, en su orden. @return list<string> */
    private static function partes(mixed $valor): array
    {
        if (!is_array($valor)) {
            return [];
        }

        return array_values(array_filter(self::PARTES, static fn(string $p) => in_array($p, $valor, true)));
    }
}
