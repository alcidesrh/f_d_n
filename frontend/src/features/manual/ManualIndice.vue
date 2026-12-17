<!--
  Índice del manual para leer: el árbol de temas y tutoriales, plegable.
  Se abre solo el camino hasta la entrada actual; con una búsqueda
  (`visibles`), solo lo que coincide y todo abierto.
-->
<template>
  <nav class="indice" aria-label="Índice del manual">
    <!-- Sin entradas, ya lo dice la página: aquí solo la búsqueda sin resultados. -->
    <p v-if="visibles && !filasVisibles.length" class="px-2 py-4 text-sm text-muted-color">
      Nada coincide con la búsqueda.
    </p>
    <div
      v-for="f in filasVisibles"
      :key="f.nodo.entrada.id"
      class="fila"
      :class="{ 'fila--actual': f.nodo.entrada.id === actual }"
      :style="{ paddingLeft: `${f.nodo.nivel * 0.85}rem` }"
    >
      <button
        v-if="f.nodo.hijos.length"
        type="button"
        class="flecha"
        :aria-expanded="abierto(f.nodo.entrada.id)"
        :aria-label="`${abierto(f.nodo.entrada.id) ? 'Cerrar' : 'Abrir'} ${f.nodo.entrada.titulo}`"
        @click="alternar(f.nodo.entrada.id)"
      >
        <icon :name="abierto(f.nodo.entrada.id) ? 'expand-more' : 'chevron-right'" />
      </button>
      <span v-else class="flecha" aria-hidden="true" />
      <RouterLink
        :to="{ name: 'manual', params: { id: f.nodo.entrada.id } }"
        class="enlace"
        :aria-current="f.nodo.entrada.id === actual ? 'page' : undefined"
        @click="abrir(f.nodo.entrada.id)"
      >
        <icon :name="iconoDe(f.nodo.entrada)" class="shrink-0" />
        <span class="min-w-0 flex-1 truncate">{{ f.nodo.entrada.titulo }}</span>
        <Tag v-if="!f.nodo.entrada.visible" value="Borrador" severity="warn" class="shrink-0" />
      </RouterLink>
    </div>
  </nav>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { iconoDe } from '@/core/manual/reglas'
import type { NodoManual } from '@/core/manual/tipos'

const props = defineProps<{
  arbol: NodoManual[]
  actual: number | null
  /** Ids que deja una búsqueda; null: todo. */
  visibles: Set<number> | null
}>()

const abiertos = ref(new Set<number>())

/** Cada nodo con los ids de sus ancestros, en preorden. */
const todas = computed(() => {
  const filas: { nodo: NodoManual; ancestros: number[] }[] = []
  const visitar = (nodos: NodoManual[], ancestros: number[]) =>
    nodos.forEach((nodo) => {
      filas.push({ nodo, ancestros })
      visitar(nodo.hijos, [...ancestros, nodo.entrada.id])
    })
  visitar(props.arbol, [])
  return filas
})

const abierto = (id: number) => props.visibles !== null || abiertos.value.has(id)

const filasVisibles = computed(() =>
  todas.value.filter(
    (f) =>
      (!props.visibles || props.visibles.has(f.nodo.entrada.id)) &&
      f.ancestros.every((id) => abierto(id)),
  ),
)

function alternar(id: number) {
  const nuevos = new Set(abiertos.value)
  if (!nuevos.delete(id)) nuevos.add(id)
  abiertos.value = nuevos
}

function abrir(id: number) {
  if (!abiertos.value.has(id)) abiertos.value = new Set([...abiertos.value, id])
}

// El camino hasta la entrada actual queda abierto (y ella, si es un tema).
watch(
  [() => props.actual, todas],
  ([actual]) => {
    const fila = todas.value.find((f) => f.nodo.entrada.id === actual)
    if (fila) abiertos.value = new Set([...abiertos.value, ...fila.ancestros, fila.nodo.entrada.id])
  },
  { immediate: true },
)
</script>

<style scoped>
.indice {
  display: grid;
  gap: 0.1rem;
}
.fila {
  display: flex;
  align-items: center;
  min-width: 0;
  border-radius: var(--p-border-radius-md);
}
.fila:hover {
  background: var(--p-content-hover-background);
}
.fila--actual {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
}
.flecha {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2rem;
  height: 2.25rem;
  color: var(--p-text-muted-color);
}
.enlace {
  display: flex;
  flex: 1;
  align-items: center;
  gap: 0.5rem;
  min-width: 0;
  min-height: 2.25rem;
  padding-right: 0.5rem;
  font-size: 0.9rem;
  color: inherit;
  text-decoration: none;
}
</style>
