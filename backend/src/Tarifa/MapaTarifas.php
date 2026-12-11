<?php

declare(strict_types=1);

namespace App\Tarifa;

use App\Acceso\Autorizacion;
use App\Entity\BoletoTarifa;
use App\Entity\Empresa;
use App\Entity\Enclave;
use App\Entity\Parada;
use App\Entity\Ruta;
use App\Entity\Trayecto;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Tarifas para el mapa de tarifas (`/tarifas/mapa`): por ruta (sus paradas con
 * ubicación y los trayectos de sus pares de paradas, ADR-030) o por un par
 * origen→destino suelto, con las empresas del usuario (el filtro de la
 * lista). Solo lectura: la pantalla las crea, cambia y borra por la API
 * genérica de `BoletoTarifa`.
 */
final class MapaTarifas
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Autorizacion $autorizacion,
    ) {}

    /**
     * `null` si la ruta no existe. Los trayectos vienen en el orden de sus
     * paradas (`desde`/`hasta` son índices en `paradas`), también los que no
     * tienen tarifas (para agregarles la primera).
     *
     * @return array{ruta: array{id: int, nombre: string, paradas: list<array<string, mixed>>}, trayectos: list<array<string, mixed>>, empresas: list<array{id: int, nombre: string}>}|null
     */
    public function ruta(int $rutaId): ?array
    {
        // Con sus paradas y enclaves en la misma consulta: cada enclave suelto es una consulta (ADR-046).
        $ruta = $this->em->createQueryBuilder()
            ->select("r", "p", "e")->from(Ruta::class, "r")
            ->leftJoin("r.paradas", "p")
            ->leftJoin("p.enclave", "e")
            ->where("r.id = :id")
            ->setParameter("id", $rutaId)
            ->getQuery()->getOneOrNullResult();
        if (!$ruta instanceof Ruta) {
            return null;
        }

        $paradas = $ruta->getParadas()->toArray();
        usort($paradas, static fn(Parada $a, Parada $b) => $a->getOrden() <=> $b->getOrden());
        $enclaves = array_map(static fn(Parada $p) => $p->getEnclave(), $paradas);

        return [
            "ruta" => ["id" => (int) $ruta->getId(), "nombre" => $ruta->getNombre(), "paradas" => $this->paradas($enclaves)],
            "trayectos" => $this->trayectos($enclaves),
            "empresas" => $this->empresas(),
        ];
    }

    /**
     * Las tarifas del trayecto origen→destino, con la línea entre sus dos
     * enclaves. `null` si alguno no existe o son el mismo. Si no hay un
     * `Trayecto` para el par (ninguna ruta lo une), la línea sale igual y
     * `trayectos` va vacío.
     *
     * @return array{ruta: array{id: null, nombre: string, paradas: list<array<string, mixed>>}, trayectos: list<array<string, mixed>>, empresas: list<array{id: int, nombre: string}>}|null
     */
    public function trayecto(int $origenId, int $destinoId): ?array
    {
        if ($origenId === $destinoId) {
            return null;
        }
        $origen = $this->em->find(Enclave::class, $origenId);
        $destino = $this->em->find(Enclave::class, $destinoId);
        if (!$origen instanceof Enclave || !$destino instanceof Enclave) {
            return null;
        }
        $enclaves = [$origen, $destino];

        return [
            "ruta" => ["id" => null, "nombre" => $origen->getNombre() . " → " . $destino->getNombre(), "paradas" => $this->paradas($enclaves)],
            "trayectos" => $this->trayectos($enclaves),
            "empresas" => $this->empresas(),
        ];
    }

    /**
     * Los trayectos con tarifas que salen del enclave o llegan a él (modo
     * «Enclave tarifas»). `paradas` empieza por el enclave y sigue con los
     * del otro extremo, por nombre; en cada trayecto, `desde`/`hasta` son
     * índices en `paradas` (el de un trayecto que llega va de mayor a menor).
     * `null` si el enclave no existe.
     *
     * @return array{ruta: array{id: null, nombre: string, paradas: list<array<string, mixed>>}, trayectos: list<array<string, mixed>>, empresas: list<array{id: int, nombre: string}>}|null
     */
    public function enclave(int $enclaveId): ?array
    {
        $enclave = $this->em->find(Enclave::class, $enclaveId);
        if (!$enclave instanceof Enclave) {
            return null;
        }

        $tarifas = $this->em->createQueryBuilder()
            ->select("b", "t", "o", "d", "em", "bu", "bc", "u")->from(BoletoTarifa::class, "b")
            ->join("b.trayecto", "t")
            ->join("t.origen", "o")
            ->join("t.destino", "d")
            ->leftJoin("b.empresa", "em")
            ->leftJoin("b.bus", "bu")
            ->leftJoin("b.busClase", "bc")
            ->leftJoin("b.usuario", "u")
            ->where("IDENTITY(t.origen) = :id OR IDENTITY(t.destino) = :id")
            ->setParameter("id", $enclaveId)
            ->orderBy("b.vigenteDesde", "DESC")
            ->getQuery()->getResult();

        $trayectos = [];
        $agrupadas = [];
        $otros = [];
        foreach ($tarifas as $tarifa) {
            $trayecto = $tarifa->getTrayecto();
            $id = (int) $trayecto->getId();
            $trayectos[$id] = $trayecto;
            $agrupadas[$id][] = $this->tarifa($tarifa);
            $otro = $trayecto->getOrigen()->getId() === $enclaveId ? $trayecto->getDestino() : $trayecto->getOrigen();
            $otros[(int) $otro->getId()] = $otro;
        }
        $otros = array_values($otros);
        usort($otros, static fn(Enclave $a, Enclave $b) => strcasecmp($a->getNombre(), $b->getNombre()));
        $enclaves = [$enclave, ...$otros];
        $indice = array_flip(array_map(static fn(Enclave $e) => (int) $e->getId(), $enclaves));

        $salida = [];
        foreach ($trayectos as $id => $trayecto) {
            $salida[] = [
                "id" => $id,
                "desde" => $indice[(int) $trayecto->getOrigen()->getId()],
                "hasta" => $indice[(int) $trayecto->getDestino()->getId()],
                "origen" => $trayecto->getOrigen()->getNombre(),
                "destino" => $trayecto->getDestino()->getNombre(),
                "tarifas" => $agrupadas[$id],
            ];
        }

        return [
            "ruta" => ["id" => null, "nombre" => $enclave->getNombre(), "paradas" => $this->paradas($enclaves)],
            "trayectos" => $salida,
            "empresas" => $this->empresas(),
        ];
    }

    /**
     * Las empresas activas donde el usuario tiene alguna asignación (todas si
     * su alcance es sobre todas): las mismas cuyas tarifas ve (`TenantFilter`).
     *
     * @return list<array{id: int, nombre: string}>
     */
    private function empresas(): array
    {
        $ids = $this->autorizacion->permisos()->general()->empresas();
        $consulta = $this->em->createQueryBuilder()
            ->select("e")->from(Empresa::class, "e")
            ->where("e.activa = true");
        if ($ids !== null) {
            $consulta->andWhere("e.id IN (:ids)")->setParameter("ids", $ids === [] ? [0] : $ids);
        }
        $empresas = array_map(static fn(Empresa $e) => ["id" => (int) $e->getId(), "nombre" => (string) $e->getNombreCorto()], $consulta->getQuery()->getResult());
        usort($empresas, static fn(array $a, array $b) => strcasecmp($a["nombre"], $b["nombre"]));

        return $empresas;
    }

    /**
     * @param list<Enclave> $enclaves en orden
     * @return list<array<string, mixed>>
     */
    private function paradas(array $enclaves): array
    {
        return array_map(static fn(Enclave $e, int $i) => [
            "orden" => $i,
            "enclaveId" => (int) $e->getId(),
            "nombre" => $e->getNombre(),
            "latitud" => self::coordenada($e->getLatitud()),
            "longitud" => self::coordenada($e->getLongitud()),
            // Inactivo: el mapa no muestra la parada (la ruta sí pasa por ella).
            "activo" => $e->isActivo(),
        ], $enclaves, array_keys($enclaves));
    }

    /**
     * @param list<Enclave> $enclaves en orden de la ruta
     * @return list<array<string, mixed>>
     */
    private function trayectos(array $enclaves): array
    {
        $ids = array_values(array_unique(array_map(static fn(Enclave $e) => (int) $e->getId(), $enclaves)));
        if (count($ids) < 2) {
            return [];
        }

        // Un trayecto por par (origen, destino); la ruta puede repetir un enclave.
        $porPar = [];
        foreach ($this->em->createQueryBuilder()
            ->select("t")->from(Trayecto::class, "t")
            ->where("IDENTITY(t.origen) IN (:ids)")->andWhere("IDENTITY(t.destino) IN (:ids)")
            ->setParameter("ids", $ids)
            ->getQuery()->getResult() as $t) {
            $porPar[$t->getOrigen()->getId() . "-" . $t->getDestino()->getId()] = $t;
        }

        // Pares en orden de la ruta (i < j), con su trayecto si existe.
        $pares = [];
        for ($i = 0; $i < count($enclaves); $i++) {
            for ($j = $i + 1; $j < count($enclaves); $j++) {
                $clave = $enclaves[$i]->getId() . "-" . $enclaves[$j]->getId();
                if (isset($porPar[$clave])) {
                    $pares[] = [$i, $j, $porPar[$clave]];
                }
            }
        }
        if ($pares === []) {
            return [];
        }

        $tarifas = $this->em->createQueryBuilder()
            // Con lo que muestra cada tarifa (`tarifa()`): si no, una consulta por empresa, bus, clase y usuario.
            ->select("b", "em", "bu", "bc", "u")->from(BoletoTarifa::class, "b")
            ->leftJoin("b.empresa", "em")
            ->leftJoin("b.bus", "bu")
            ->leftJoin("b.busClase", "bc")
            ->leftJoin("b.usuario", "u")
            ->where("b.trayecto IN (:trayectos)")
            ->setParameter("trayectos", array_map(static fn(array $p) => $p[2], $pares))
            ->orderBy("b.vigenteDesde", "DESC")
            ->getQuery()->getResult();

        $agrupadas = [];
        foreach ($tarifas as $tarifa) {
            $agrupadas[(int) $tarifa->getTrayecto()->getId()][] = $this->tarifa($tarifa);
        }

        $salida = [];
        foreach ($pares as [$i, $j, $trayecto]) {
            $salida[] = [
                "id" => (int) $trayecto->getId(),
                "desde" => $i,
                "hasta" => $j,
                "origen" => $enclaves[$i]->getNombre(),
                "destino" => $enclaves[$j]->getNombre(),
                "tarifas" => $agrupadas[(int) $trayecto->getId()] ?? [],
            ];
        }

        return $salida;
    }

    /** @return array<string, mixed> */
    private function tarifa(BoletoTarifa $t): array
    {
        return [
            "id" => (int) $t->getId(),
            "nombre" => $t->getNombre(),
            "clase" => $t->getClase()->value,
            "empresaId" => $t->getEmpresa()?->getId(),
            "empresa" => $t->getEmpresa()?->getNombreCorto(),
            "busId" => $t->getBus()?->getId(),
            "bus" => $t->getBus()?->getCodigo(),
            "busClaseId" => $t->getBusClase()?->getId(),
            "busClase" => $t->getBusClase()?->getNombre(),
            "precio" => $t->getPrecioMonto(),
            "importe" => $t->getImporte(),
            "horaDesde" => $t->getHoraDesde()?->format("H:i"),
            "horaHasta" => $t->getHoraHasta()?->format("H:i"),
            "vigenteDesde" => $t->getVigenteDesde()->format("Y-m-d H:i"),
            "usuario" => $t->getUsuario()?->getFullName() ?? $t->getUsuario()?->getUsername(),
        ];
    }

    private static function coordenada(?string $valor): ?float
    {
        return $valor === null || $valor === "" ? null : (float) $valor;
    }
}
