<?php

declare(strict_types=1);

namespace App\Manual;

use App\Entity\Enum\TipoEntradaManual;
use App\Entity\ManualEntrada;
use App\Entity\ManualRecurso;
use App\Entity\Usuario;
use Doctrine\ORM\EntityManagerInterface;

/**
 * Manual de uso (ADR-083): el índice (temas y tutoriales en árbol), el
 * contenido de cada entrada y su edición. Quien no edita no ve las entradas
 * en borrador (`visible` falso) ni lo que cuelga de ellas. Cada escritura
 * responde el índice completo para que el editor reemplace su copia.
 */
final class Manual
{
    public function __construct(
        private readonly EntityManagerInterface $em,
        private readonly Recursos $recursos,
    ) {}

    /**
     * Todas las entradas en orden de árbol plano (padre, posición); sin
     * `$todo`, sin las ocultas.
     *
     * @return list<array<string, mixed>>
     */
    public function indice(bool $todo): array
    {
        $entradas = $this->entradas();
        $ocultas = $todo ? [] : $this->ocultas($entradas);

        return array_values(array_map(
            self::fila(...),
            array_filter($entradas, static fn(ManualEntrada $e) => !isset($ocultas[$e->getId()])),
        ));
    }

    /** @return array<string, mixed> */
    public function entrada(int $id, bool $todo): array
    {
        $entrada = $this->em->find(ManualEntrada::class, $id);
        if ($entrada === null || (!$todo && isset($this->ocultas($this->entradas())[$id]))) {
            throw new ManualRechazado("Esa entrada del manual no existe.", "entrada_inexistente", 404);
        }

        return $this->detalle($entrada);
    }

    /**
     * `{ tipo, padre?, titulo, icono?, resumen?, visible? }`: al final de su
     * tema (o de la raíz), en borrador salvo `visible`: así nadie ve un
     * tutorial a medio armar.
     *
     * @return array{entradas: list<array<string, mixed>>, entrada: array<string, mixed>}
     */
    public function crear(array $datos, Usuario $usuario): array
    {
        $padre = $this->padre(Campos::id($datos["padre"] ?? null));
        $qb = $this->em->createQueryBuilder()->select("COUNT(e.id)")->from(ManualEntrada::class, "e");
        $padre ? $qb->where("e.padre = :padre")->setParameter("padre", $padre) : $qb->where("e.padre IS NULL");
        $hermanos = (int) $qb->getQuery()->getSingleScalarResult();

        $entrada = new ManualEntrada(Campos::tipo($datos), Campos::titulo($datos), $padre, $hermanos);
        $entrada->describir($entrada->getTitulo(), Campos::icono($datos), Campos::resumen($datos), Campos::booleano($datos, "visible", false))->tocar($usuario);
        $this->em->persist($entrada);
        $this->em->flush();

        return ["entradas" => $this->indice(true), "entrada" => $this->detalle($entrada)];
    }

    /**
     * `{ titulo, icono?, resumen?, visible?, bloques? }`. Los bloques, solo
     * en un tutorial.
     *
     * @return array{entradas: list<array<string, mixed>>, entrada: array<string, mixed>}
     */
    public function guardar(int $id, array $datos, Usuario $usuario): array
    {
        $entrada = $this->entrada_($id);
        $entrada->describir(Campos::titulo($datos), Campos::icono($datos), Campos::resumen($datos), Campos::booleano($datos, "visible", $entrada->isVisible()));
        if ($entrada->esTutorial() && array_key_exists("bloques", $datos)) {
            $entrada->setBloques(Bloques::normalizar($datos["bloques"], $this->tipos(Bloques::recursos($datos["bloques"]))));
        }
        $entrada->tocar($usuario);
        $this->em->flush();

        return ["entradas" => $this->indice(true), "entrada" => $this->detalle($entrada)];
    }

    /**
     * Publicar o pasar a borrador. Publicar deja a la vista la entrada: con
     * ella, los temas que la contienen y, si es un tema, todo lo que tiene
     * dentro (`Arbol::aPublicar`). Pasar a borrador solo toca la entrada (lo
     * que cuelga de ella deja de verse con ella). `publicadas` dice cuántas
     * pasaron de borrador a publicadas.
     *
     * @return array{entradas: list<array<string, mixed>>, entrada: array<string, mixed>, publicadas: int}
     */
    public function publicar(int $id, bool $visible, Usuario $usuario): array
    {
        $entrada = $this->entrada_($id);
        $publicadas = 0;
        if (!$visible) {
            $entrada->setVisible(false);
        } else {
            $entradas = [];
            foreach ($this->entradas() as $e) {
                $entradas[(int) $e->getId()] = $e;
            }
            $padres = array_map(static fn(ManualEntrada $e) => $e->getPadre()?->getId(), $entradas);
            foreach (Arbol::aPublicar($padres, $id, !$entrada->esTutorial()) as $x) {
                if (!$entradas[$x]->isVisible()) {
                    $entradas[$x]->setVisible(true);
                    $publicadas++;
                }
            }
        }
        $entrada->tocar($usuario);
        $this->em->flush();

        return ["entradas" => $this->indice(true), "entrada" => $this->detalle($entrada), "publicadas" => $publicadas];
    }

    /** Con todo lo que cuelga de ella (los archivos quedan en la biblioteca). */
    public function eliminar(int $id): array
    {
        $this->em->remove($this->entrada_($id));
        $this->em->flush();
        $this->em->clear();

        return $this->indice(true);
    }

    /** `{ arbol: [{ id, hijos?: [...] }] }` con todas las entradas (`Arbol::colocar`). */
    public function ordenar(array $datos): array
    {
        $entradas = [];
        foreach ($this->entradas() as $e) {
            $entradas[(int) $e->getId()] = $e;
        }
        $tutoriales = array_map(static fn(ManualEntrada $e) => $e->esTutorial(), $entradas);
        foreach (Arbol::colocar($datos["arbol"] ?? null, $tutoriales) as $c) {
            $entradas[$c["id"]]->colocar($c["padre"] === null ? null : $entradas[$c["padre"]], $c["posicion"]);
        }
        $this->em->flush();

        return $this->indice(true);
    }

    /**
     * La biblioteca: cada archivo con los tutoriales que lo usan, lo más
     * reciente primero.
     *
     * @return list<array<string, mixed>>
     */
    public function recursos(): array
    {
        $usos = $this->usos();
        $recursos = $this->em->getRepository(ManualRecurso::class)->findBy([], ["id" => "DESC"]);

        return array_map(fn(ManualRecurso $r) => [...$this->recursos->presentar($r), "usos" => $usos[$r->getId()] ?? []], $recursos);
    }

    /** No se borra un archivo que algún tutorial usa. */
    public function eliminarRecurso(int $id): array
    {
        $recurso = $this->em->find(ManualRecurso::class, $id) ?? throw new ManualRechazado("Ese archivo no existe.", "recurso_inexistente", 404);
        $usos = $this->usos()[$id] ?? [];
        if ($usos !== []) {
            throw new ManualRechazado(sprintf("Se usa en «%s»: quítelo de ahí antes de eliminarlo.", implode("», «", array_column($usos, "titulo"))), "recurso_en_uso", 409);
        }
        $this->recursos->borrar($recurso);
        $this->em->flush();

        return $this->recursos();
    }

    // ── Internos ────────────────────────────────────────────────────────────

    /** @return list<ManualEntrada> */
    private function entradas(): array
    {
        return $this->em->createQuery("SELECT e FROM App\Entity\ManualEntrada e ORDER BY e.posicion, e.id")->getResult();
    }

    /**
     * @param list<ManualEntrada> $entradas
     *
     * @return array<int, true>
     */
    private function ocultas(array $entradas): array
    {
        return Arbol::ocultas(array_map(static fn(ManualEntrada $e) => [
            "id" => (int) $e->getId(),
            "padre" => $e->getPadre()?->getId(),
            "visible" => $e->isVisible(),
        ], $entradas));
    }

    private function entrada_(int $id): ManualEntrada
    {
        return $this->em->find(ManualEntrada::class, $id) ?? throw new ManualRechazado("Esa entrada del manual no existe.", "entrada_inexistente", 404);
    }

    private function padre(?int $id): ?ManualEntrada
    {
        if ($id === null) {
            return null;
        }
        $padre = $this->entrada_($id);
        if ($padre->esTutorial()) {
            throw new ManualRechazado("Un tutorial no puede tener entradas dentro: elija un tema.", "tutorial_con_hijos");
        }

        return $padre;
    }

    /**
     * @param list<int> $ids
     *
     * @return array<int, \App\Entity\Enum\TipoRecursoManual>
     */
    private function tipos(array $ids): array
    {
        $tipos = [];
        foreach ($ids === [] ? [] : $this->em->getRepository(ManualRecurso::class)->findBy(["id" => $ids]) as $r) {
            $tipos[(int) $r->getId()] = $r->getTipo();
        }

        return $tipos;
    }

    /**
     * Qué tutoriales usa cada archivo.
     *
     * @return array<int, list<array{id: int, titulo: string}>>
     */
    private function usos(): array
    {
        $usos = [];
        $tutoriales = $this->em->getRepository(ManualEntrada::class)->findBy(["tipo" => TipoEntradaManual::Tutorial], ["titulo" => "ASC"]);
        foreach ($tutoriales as $t) {
            foreach (Bloques::recursos($t->getBloques()) as $id) {
                $usos[$id][] = ["id" => (int) $t->getId(), "titulo" => $t->getTitulo()];
            }
        }

        return $usos;
    }

    /** @return array<string, mixed> */
    private static function fila(ManualEntrada $e): array
    {
        return [
            "id" => $e->getId(),
            "padre" => $e->getPadre()?->getId(),
            "tipo" => $e->getTipo()->value,
            "titulo" => $e->getTitulo(),
            "icono" => $e->getIcono(),
            "resumen" => $e->getResumen(),
            "visible" => $e->isVisible(),
            "posicion" => $e->getPosicion(),
        ];
    }

    /** La fila con su contenido y los archivos que muestra (con su URL firmada). */
    private function detalle(ManualEntrada $e): array
    {
        $recursos = [];
        $ids = Bloques::recursos($e->getBloques());
        foreach ($ids === [] ? [] : $this->em->getRepository(ManualRecurso::class)->findBy(["id" => $ids]) as $r) {
            $recursos[(string) $r->getId()] = $this->recursos->presentar($r);
        }
        $autor = $e->getActualizadoPor();

        return [
            ...self::fila($e),
            "bloques" => $e->getBloques(),
            "recursos" => (object) $recursos,
            "actualizadoEn" => $e->getActualizadoEn()->format(\DATE_ATOM),
            "actualizadoPor" => $autor ? ($autor->getFullName() ?: $autor->getUsername()) : null,
        ];
    }
}
