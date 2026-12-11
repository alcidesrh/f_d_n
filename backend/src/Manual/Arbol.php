<?php

declare(strict_types=1);

namespace App\Manual;

/**
 * Reglas del índice del manual (puro, ADR-083): qué entradas no ve quien
 * no edita (las ocultas y todo lo que cuelga de ellas), qué se publica con
 * una entrada y el orden nuevo que manda el editor.
 */
final class Arbol
{
    public const PROFUNDIDAD = 8;

    /**
     * Ids que no ve quien no edita: las que no son visibles y sus
     * descendientes.
     *
     * @param list<array{id: int, padre: ?int, visible: bool}> $entradas
     *
     * @return array<int, true>
     */
    public static function ocultas(array $entradas): array
    {
        $porId = [];
        foreach ($entradas as $e) {
            $porId[$e["id"]] = $e;
        }
        $oculta = [];
        $resolver = function (int $id, int $vueltas = 0) use (&$resolver, &$oculta, $porId): bool {
            if (isset($oculta[$id])) {
                return $oculta[$id];
            }
            $e = $porId[$id] ?? null;
            // Un padre que no está (o un ciclo, que el orden no admite) no oculta.
            $valor = $e !== null && $vueltas <= count($porId)
                && (!$e["visible"] || ($e["padre"] !== null && $resolver($e["padre"], $vueltas + 1)));

            return $oculta[$id] = $valor;
        };

        $resultado = [];
        foreach ($porId as $id => $_) {
            if ($resolver($id)) {
                $resultado[$id] = true;
            }
        }

        return $resultado;
    }

    /**
     * Lo que hay que publicar para que `$id` se vea: ella y los temas que la
     * contienen (si alguno sigue en borrador, ella no se ve) y, con
     * `$conContenido` (un tema), todo lo que cuelga de ella.
     *
     * @param array<int, ?int> $padres todas las entradas: id → padre
     *
     * @return list<int>
     */
    public static function aPublicar(array $padres, int $id, bool $conContenido): array
    {
        $ids = [$id => $id];
        $actual = $padres[$id] ?? null;
        while ($actual !== null && !isset($ids[$actual]) && count($ids) <= count($padres)) {
            $ids[$actual] = $actual;
            $actual = $padres[$actual] ?? null;
        }
        if ($conContenido) {
            $hijos = [];
            foreach ($padres as $hijo => $padre) {
                if ($padre !== null) {
                    $hijos[$padre][] = $hijo;
                }
            }
            $pendientes = [$id];
            while ($pendientes !== []) {
                foreach ($hijos[array_pop($pendientes)] ?? [] as $hijo) {
                    if (!isset($ids[$hijo])) {
                        $ids[$hijo] = $hijo;
                        $pendientes[] = $hijo;
                    }
                }
            }
        }

        return array_values($ids);
    }

    /**
     * `[{ id, hijos?: [...] }]` con todas las entradas, cada una una vez →
     * dónde va cada una. Un tutorial no tiene hijos y el árbol no pasa de
     * `PROFUNDIDAD` niveles.
     *
     * @param array<int, bool> $tutoriales todas las entradas: id → es tutorial
     *
     * @return list<array{id: int, padre: ?int, posicion: int}>
     */
    public static function colocar(mixed $arbol, array $tutoriales): array
    {
        $colocadas = [];
        self::recorrer($arbol, null, 1, $tutoriales, $colocadas);
        if (count($colocadas) !== count($tutoriales)) {
            throw new ManualRechazado("El orden no incluye todas las entradas; recargue e intente otra vez.", "orden_incompleto", 409);
        }

        return array_values($colocadas);
    }

    /**
     * @param array<int, bool> $tutoriales
     * @param array<int, array{id: int, padre: ?int, posicion: int}> $colocadas
     */
    private static function recorrer(mixed $nodos, ?int $padre, int $nivel, array $tutoriales, array &$colocadas): void
    {
        if (!is_array($nodos) || !array_is_list($nodos)) {
            throw new ManualRechazado("El orden no es válido.", "orden_invalido");
        }
        if ($nodos !== [] && $nivel > self::PROFUNDIDAD) {
            throw new ManualRechazado(sprintf("El índice no puede pasar de %d niveles.", self::PROFUNDIDAD), "orden_profundo");
        }
        foreach ($nodos as $posicion => $nodo) {
            $id = is_array($nodo) ? ($nodo["id"] ?? null) : null;
            if (!is_int($id) || !array_key_exists($id, $tutoriales)) {
                throw new ManualRechazado("El orden incluye una entrada que no existe; recargue e intente otra vez.", "orden_desfasado", 409);
            }
            if (isset($colocadas[$id])) {
                throw new ManualRechazado("El orden repite una entrada.", "orden_invalido");
            }
            $colocadas[$id] = ["id" => $id, "padre" => $padre, "posicion" => $posicion];
            $hijos = $nodo["hijos"] ?? [];
            if ($hijos !== [] && $tutoriales[$id]) {
                throw new ManualRechazado("Un tutorial no puede tener entradas dentro; conviértalo en tema o muévalas.", "tutorial_con_hijos");
            }
            self::recorrer($hijos, $id, $nivel + 1, $tutoriales, $colocadas);
        }
    }
}
