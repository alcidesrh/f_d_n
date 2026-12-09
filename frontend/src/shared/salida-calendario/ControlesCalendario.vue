<!--
  Panel de control del calendario de salidas: la fecha (los días van de esa
  fecha en adelante, o en la grilla alrededor de ella; el botón de al lado
  vuelve a hoy; con `vaciable`, se limpia y queda sin fecha:
  `v-model:sin-fecha`), cuántos días se ven (con `ajustar`, también «Los que
  quepan»; con - y + se pasa a los anteriores o siguientes; `dias` lo oculta), una hora exacta (solo
  las salidas a esa hora, en todos los días), ocupación en asientos o en
  porciento, la empresa y la selección de salidas para eliminarlas («Todas»
  marca las que cumplen el filtro y la ruta fijada en la leyenda).
  `ocupacion` y `seleccion` muestran esos controles (solo tienen sentido con
  la grilla a la vista); sin `empresas`, la pantalla pone el filtro de empresa
  a su manera. El slot va al final de la fila, a la derecha, y `abajo`, en
  una fila propia debajo. Con `extraEnLinea`, lo del slot sigue a los
  controles como uno más (llena la fila y baja desde la izquierda).
-->
<template>
  <section class="controles" aria-label="Controles del calendario">
    <div class="controles__nav">
      <div class="flex items-center gap-1">
        <DatePicker v-model="fecha" date-format="dd/mm/yy" show-icon icon-display="input" :show-clear="vaciable" :placeholder="vaciable ? 'Cualquier fecha' : undefined" :class="vaciable ? 'w-[11rem]' : 'w-[9.5rem]'" size="small" input-class="tabular-nums" aria-label="Fecha" />
        <Button severity="secondary" outlined size="small" class="tap-target" aria-label="Volver a hoy" v-tooltip.bottom="'Hoy'" @click="emit('hoy')">
          <template #icon><icon name="refresh" /></template>
        </Button>
      </div>

      <div v-if="dias" class="flex items-center gap-1" role="group" aria-label="Días visibles">
        <Button severity="secondary" outlined size="small" class="tap-target" :aria-label="`${etiquetaDias} antes`" v-tooltip.bottom="`${etiquetaDias} antes`" @click="store.mover(-1)">
          <template #icon><icon name="remove" /></template>
        </Button>
        <Select v-model="store.dias" :options="opcionesDias" option-label="l" option-value="v" size="small" :class="ajustar ? 'w-[12rem]' : 'w-[7.5rem]'" aria-label="Días visibles" />
        <Button severity="secondary" outlined size="small" class="tap-target" :aria-label="`${etiquetaDias} después`" v-tooltip.bottom="`${etiquetaDias} después`" @click="store.mover(1)">
          <template #icon><icon name="add" /></template>
        </Button>
      </div>

      <Select v-model="store.hora" :options="horas" option-label="l" option-value="v" filter show-clear size="small" class="w-[9rem]" placeholder="Todas las horas" empty-message="Sin salidas" empty-filter-message="Ninguna" aria-label="Hora de salida">
        <template #dropdownicon><icon name="schedule-outline" /></template>
      </Select>

      <label v-if="ocupacion" class="flex items-center gap-2 text-sm">
        <ToggleSwitch v-model="porciento" input-id="cal-porciento" />
        <span>En porciento</span>
      </label>

      <div v-if="puedeEliminar" class="controles__seleccion" role="group" aria-label="Selección">
        <Button :label="store.seleccionando ? 'Terminar' : 'Seleccionar'" size="small" :severity="store.seleccionando ? 'primary' : 'secondary'" :outlined="!store.seleccionando" :aria-pressed="store.seleccionando" @click="store.seleccionando ? store.salirDeSeleccion() : (store.seleccionando = true)">
          <template #icon><icon :name="store.seleccionando ? 'close' : 'check-box-outline'" class="mr-1" /></template>
        </Button>
        <Button :label="store.todasMarcadas ? 'Ninguna' : 'Todas'" size="small" severity="secondary" outlined :disabled="!store.seleccionables.length" v-tooltip.bottom="ayudaTodas" @click="store.seleccionarTodas()">
          <template #icon><icon name="select-all" class="mr-1" /></template>
        </Button>
        <Button v-if="store.seleccion.size" :label="`Eliminar (${store.seleccion.size})`" size="small" severity="danger" @click="emit('eliminar')">
          <template #icon><icon name="delete-outline" class="mr-1" /></template>
        </Button>
      </div>

      <div v-if="$slots.default" class="controles__extra" :class="{ 'controles__extra--en-linea': extraEnLinea }"><slot /></div>
    </div>

    <div v-if="$slots.abajo" class="controles__abajo"><slot name="abajo" /></div>

    <div v-if="empresas && (store.opciones?.empresas.length ?? 0) > 1" class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Empresas">
      <button v-for="e in store.opciones?.empresas ?? []" :key="e.id" type="button" class="estado" :class="{ 'estado--activo': store.empresa === e.id }" :aria-pressed="store.empresa === e.id" @click="store.empresa = store.empresa === e.id ? null : e.id">
        <span class="estado__tono" :style="{ '--tono': tonoEmpresa(e.id) }" aria-hidden="true" />
        {{ e.nombre }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { type Dias, horaMinuto, tonoEmpresa } from "@/core/salida/calendario";
import { aDia, deDia } from "@/core/salida/filtro";
import { useCalendarioSalidasStore } from "./store";

const props = withDefaults(defineProps<{ dias?: boolean; ajustar?: boolean; ocupacion?: boolean; seleccion?: boolean; empresas?: boolean; extraEnLinea?: boolean; vaciable?: boolean }>(), { dias: true, ajustar: false, ocupacion: true, seleccion: false, empresas: true, extraEnLinea: false, vaciable: false });
/** Con `vaciable`, la fecha se puede limpiar (sin fecha: cualquier día). */
const sinFecha = defineModel<boolean>("sinFecha", { default: false });
const emit = defineEmits<{ hoy: []; eliminar: [] }>();

const OPCIONES_DIAS: { v: Dias; l: string }[] = [
  { v: 1, l: "1 día" },
  { v: 7, l: "7 días" },
  { v: 15, l: "15 días" },
  { v: 30, l: "30 días" },
];

const store = useCalendarioSalidasStore();

const fecha = computed<Date | null>({
  get: () => (sinFecha.value ? null : deDia(store.fecha)),
  set: (d) => {
    if (d) {
      sinFecha.value = false;
      store.irA(aDia(d));
    } else if (props.vaciable) sinFecha.value = true;
  },
});
/** Las horas con salidas en los días cargados, con cuántas hay («06:30 · 4»). */
const horas = computed(() => {
  const n = new Map<string, number>();
  for (const s of store.datos?.items ?? []) n.set(horaMinuto(s.fecha), (n.get(horaMinuto(s.fecha)) ?? 0) + 1);
  if (store.hora && !n.has(store.hora)) n.set(store.hora, 0);
  return [...n].sort(([a], [b]) => a.localeCompare(b)).map(([v, c]) => ({ v, l: `${v} · ${c}` }));
});
const ayudaTodas = computed(() => {
  const ruta = store.fijada !== null ? store.rutaPorId.get(store.fijada)?.nombre : null;
  return `Las ${store.seleccionables.length} salidas a la vista${ruta ? ` de ${ruta}` : ""}${store.hora ? ` a las ${store.hora}` : ""}`;
});
/** Con la grilla, primero «Los que quepan» a lo ancho. */
const opcionesDias = computed(() => (props.ajustar ? [{ v: "ajustar" as const, l: "Los que quepan" }, ...OPCIONES_DIAS] : OPCIONES_DIAS));
/** Lo que salta - o +: los días que se ven. */
const etiquetaDias = computed(() => (store.columnas.length === 1 ? "1 día" : `${store.columnas.length} días`));
const porciento = computed({ get: () => store.modo === "porciento", set: (v: boolean) => (store.modo = v ? "porciento" : "asientos") });
const puedeEliminar = computed(() => props.seleccion && !!store.opciones?.puede.eliminar);
</script>

<style scoped>
.controles {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}
.controles__nav {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}
.controles__seleccion {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.35rem;
  margin-left: auto;
}
.controles__extra {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  margin-left: auto;
}
.controles__abajo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1rem;
}
/* Cada pieza del slot, un control más de la fila. */
.controles__extra--en-linea {
  display: contents;
}
/* Con la selección a la vista, ella empuja a la derecha; lo extra la sigue. */
.controles__seleccion + .controles__extra {
  margin-left: 0;
}
/* Chip de filtro, igual que los de «Boletos»: fondo primary y contenido blanco cuando está activo. */
.estado {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  padding: 0.125rem 0.625rem;
  border: 1px solid var(--p-surface-300);
  border-radius: 999px;
  background: transparent;
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
}
/* El tono de la empresa, el mismo del fondo de sus fichas (algo más intenso para verse como muestra). */
.estado__tono {
  width: 0.75rem;
  height: 0.75rem;
  flex: none;
  border: 1px solid light-dark(hsl(calc(var(--tono) * 1deg) 40% 70%), hsl(calc(var(--tono) * 1deg) 30% 40%));
  border-radius: 0.2rem;
  background: light-dark(hsl(calc(var(--tono) * 1deg) 70% 88%), hsl(calc(var(--tono) * 1deg) 30% 26%));
}
.estado--activo {
  border-color: var(--p-primary-color);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
</style>
