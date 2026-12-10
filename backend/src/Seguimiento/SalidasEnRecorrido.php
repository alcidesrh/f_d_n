<?php

declare(strict_types=1);

namespace App\Seguimiento;

use App\Entity\BoletoAsiento;
use App\Entity\Enclave;
use App\Entity\Enum\EstadoBoletoAsiento;
use App\Entity\Enum\EstadoSalida;
use App\Entity\Salida;
use App\Venta\Itinerarios;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Salidas del modelo nuevo que ya salieron y sus paradas (enclaves en el orden
 * del horario de la salida), listas para trazar la ruta.
 */
class SalidasEnRecorrido
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Itinerarios $itinerarios,
    ) {}

    /**
     * Salidas con fecha desde `$desde` hasta `$ahora` (hora local).
     * El criterio es el horario, no el estado: el personal casi nunca marca "iniciada".
     * Salió toda salida que pasó su hora, no está cancelada ni finalizada y tiene al menos
     * un boleto vigente (emitido, chequeado o en tránsito); las marcadas "iniciada" salen
     * aunque no tengan boletos (y hasta `$adelanto` antes de su hora). Quien llama
     * descarta las que ya llegaron.
     *
     * @return list<array{salida: Salida, kilometros: float, paradas: list<array<string, mixed>>}>
     */
    public function buscar(\DateTimeInterface $desde, \DateTimeInterface $ahora, \DateTimeInterface $adelanto): array
    {
        $qb = $this->em->createQueryBuilder();
        $conBoletos = $this->conBoletosVigentes($desde, $ahora);
        $salio = $qb->expr()->orX('s.estado = :iniciada AND s.fecha <= :adelanto');
        if ([] !== $conBoletos) {
            $salio->add('s.id IN (:conBoletos)');
            $qb->setParameter('conBoletos', $conBoletos);
        }

        $salidas = $qb->select('s', 'r', 'b', 'e')
            ->from(Salida::class, 's')
            ->join('s.ruta', 'r')
            ->join('s.bus', 'b')
            ->leftJoin('s.empresa', 'e')
            ->where('s.fecha >= :desde')
            ->andWhere($salio)
            ->setParameter('desde', \DateTime::createFromInterface($desde))
            ->setParameter('adelanto', \DateTime::createFromInterface($adelanto))
            ->setParameter('iniciada', EstadoSalida::INICIADA)
            ->orderBy('s.fecha')
            ->getQuery()
            ->getResult();
        $paradas = $this->paradas($salidas);

        $out = [];
        foreach ($salidas as $s) {
            $out[] = ['salida' => $s, 'kilometros' => (float) $s->getRuta()->getKilometros(), 'paradas' => $paradas[$s->getId()] ?? []];
        }

        return $out;
    }

    /**
     * Ids de las salidas programadas o abordando con hora entre `$desde` y `$ahora` que tienen
     * algún boleto vigente. En dos pasos a propósito: con un `EXISTS` en la consulta de las
     * salidas, PostgreSQL prefería recorrer todos los boletos vigentes (~170 mil) para armar
     * un hash (~160 ms) en vez de buscar los de unos cientos de salidas por su índice.
     *
     * @return list<int>
     */
    private function conBoletosVigentes(\DateTimeInterface $desde, \DateTimeInterface $ahora): array
    {
        $candidatas = $this->em->createQueryBuilder()
            ->select('s.id')
            ->from(Salida::class, 's')
            ->where('s.fecha >= :desde')
            ->andWhere('s.fecha <= :ahora')
            ->andWhere('s.estado IN (:programadas)')
            ->setParameter('desde', \DateTime::createFromInterface($desde))
            ->setParameter('ahora', \DateTime::createFromInterface($ahora))
            ->setParameter('programadas', [EstadoSalida::PROGRAMADA, EstadoSalida::ABORDANDO])
            ->getQuery()
            ->getSingleColumnResult();
        if ([] === $candidatas) {
            return [];
        }

        return array_map('intval', $this->em->createQueryBuilder()
            ->select('DISTINCT IDENTITY(bo.salida)')
            ->from(BoletoAsiento::class, 'bo')
            ->where('bo.salida IN (:salidas)')
            ->andWhere('bo.estado IN (:vigentes)')
            ->setParameter('salidas', $candidatas)
            ->setParameter('vigentes', [EstadoBoletoAsiento::EMITIDO, EstadoBoletoAsiento::CHEQUEADO, EstadoBoletoAsiento::TRANSITO])
            ->getQuery()
            ->getSingleColumnResult());
    }

    /**
     * Paradas de cada salida (enclaves en el orden de su horario), en el formato de `TrazadoDeRuta::trazar()`.
     *
     * @param list<Salida> $salidas
     * @return array<int, list<array{id: int, nombre: string, latitude: mixed, longitude: mixed, departamento: ?string, activo: bool}>> por id de salida
     */
    public function paradas(array $salidas): array
    {
        if ([] === $salidas) {
            return [];
        }

        $itinerarios = $this->itinerarios->deSalidas($salidas);
        $ids = [];
        foreach ($itinerarios as $it) {
            array_push($ids, ...$it->paradas);
        }
        $enclaves = [];
        foreach ($this->em->getRepository(Enclave::class)->findBy(['id' => array_values(array_unique($ids))]) as $enclave) {
            $enclaves[$enclave->getId()] = [
                'id' => $enclave->getId(),
                'nombre' => trim((string) $enclave->getNombre()),
                'latitude' => $enclave->getLatitud(),
                'longitude' => $enclave->getLongitud(),
                'departamento' => $enclave->getDepartamento(),
                'activo' => $enclave->isActivo(),
            ];
        }

        $out = [];
        foreach ($salidas as $s) {
            $paradas = [];
            foreach ($itinerarios[$s->getId()]->paradas as $id) {
                if (isset($enclaves[$id])) {
                    $paradas[] = $enclaves[$id];
                }
            }
            $out[(int) $s->getId()] = $paradas;
        }

        return $out;
    }
}
