<!--
  Leyenda del calendario: cada ruta con salidas en la ventana y cuántas tiene.
  Pasar sobre una resalta sus salidas y atenúa las demás; pulsarla la fija:
  filtra por esa ruta hasta que se vuelva a pulsar (contraída la leyenda, la
  fijada se ve igual, al final).
-->
<template>
  <div v-if="store.rutas.length" class="leyenda" role="list" aria-label="Rutas">
    <button v-for="e in visibles" :key="e.ruta.id" type="button" role="listitem" class="leyenda__item" :class="{ 'leyenda__item--activa': store.fijada === e.ruta.id }" :title="e.ruta.nombre" :aria-pressed="store.fijada === e.ruta.id" @mouseenter="store.resaltada = e.ruta.id" @mouseleave="store.resaltada = null" @focus="store.resaltada = e.ruta.id" @blur="store.resaltada = null" @click="store.fijada = store.fijada === e.ruta.id ? null : e.ruta.id">
      <span class="leyenda__color" />
      <span class="truncate">{{ puntas(e.ruta) }}</span>
      <span class="leyenda__cuenta">{{ e.salidas }}</span>
    </button>
    <button v-if="store.rutas.length > LIMITE" type="button" class="leyenda__mas" @click="todas = !todas">
      {{ todas ? "Menos" : `+${store.rutas.length - visibles.length} rutas` }}
    </button>
  </div>
</template>

<script setup lang="ts">
import { puntas } from "@/core/salida/calendario";
import { useCalendarioSalidasStore } from "./store";

const LIMITE = 12;
const store = useCalendarioSalidasStore();
const todas = ref(false);
/** Contraída, las primeras `LIMITE` y la fijada si quedó más abajo: lo que filtra siempre se ve marcado. */
const visibles = computed(() => {
  if (todas.value) return store.rutas;
  const primeras = store.rutas.slice(0, LIMITE);
  const fijada = store.rutas.find((e) => e.ruta.id === store.fijada);
  return fijada && !primeras.includes(fijada) ? [...primeras, fijada] : primeras;
});
</script>

<style scoped>
/* Angosto: una sola fila que se desliza; ancho: todas las que quepan. */
.leyenda {
  display: flex;
  gap: 0.35rem;
  overflow-x: auto;
  padding-bottom: 0.15rem;
  scrollbar-width: thin;
}
.leyenda > * {
  flex: none;
  margin-bottom: 10px;
}
@container (min-width: 48rem) {
  .leyenda {
    flex-wrap: wrap;
    overflow-x: visible;
  }
}
.leyenda__item {
  display: inline-flex;
  max-width: 14rem;
  align-items: center;
  gap: 0.3rem;
  padding: 0.125rem 0.625rem 0.125rem 0.45rem;
  border: 1px solid var(--p-surface-300);
  border-radius: 999px;
  background: transparent;
  color: var(--p-text-color);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
}
.leyenda__item:hover,
.leyenda__item:focus-visible {
  border-color: var(--p-primary-color);
}
/* Como los chips de los filtros: el fondo primary y el contenido blanco, también la cuenta. */
.leyenda__item--activa,
.leyenda__item--activa:hover {
  border-color: var(--p-primary-color);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
.leyenda__color {
  width: 0.75rem;
  height: 0.75rem;
  flex: none;
  border-radius: 0.2rem;
  background: var(--p-surface-500);
}
.leyenda__item--activa .leyenda__color {
  background: var(--p-primary-contrast-color);
}
.leyenda__cuenta {
  color: var(--p-text-muted-color);
  font-variant-numeric: tabular-nums;
}
.leyenda__item--activa .leyenda__cuenta {
  color: inherit;
}
.leyenda__mas {
  padding: 0.2rem 0.55rem;
  border: 0;
  background: transparent;
  color: var(--p-primary-color);
  font-size: 0.75rem;
  cursor: pointer;
}
</style>
