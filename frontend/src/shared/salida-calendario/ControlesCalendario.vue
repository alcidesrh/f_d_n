<!--
  Panel de control del calendario de salidas: la fecha (los días van de esa
  fecha en adelante, o en la grilla alrededor de ella; las flechas de los
  lados pasan al día anterior o al siguiente; con `vaciable`, se limpia y
  queda sin fecha: `v-model:sin-fecha`), cuántos días se ven (`dias` lo
  oculta, y también las flechas), una hora exacta (solo las salidas a esa
  hora, en todos los días; con `grilla` no se ofrecen ni los días, que son
  los que caben, ni la hora), si se ve la demanda de cada salida («Demanda»,
  apagado por defecto) y, encendido, en asientos o en porciento, la empresa,
  la selección de salidas para eliminarlas y «Reestablecer», que vuelve a
  hoy.
  `ocupacion` y `seleccion` muestran esos controles (solo tienen sentido con
  la grilla a la vista); sin `empresas`, la pantalla pone el filtro de empresa
  a su manera. El slot va al final de la fila, a la derecha, y `abajo`, en
  una fila propia debajo. Con `extraEnLinea`, lo del slot sigue a los
  controles como uno más (llena la fila y baja desde la izquierda).
  Con `fechaYHora`, la hora va en el mismo selector de la fecha (un `DatePicker`
  con hora, de cinco en cinco minutos) en vez de la lista de horas: sin hora
  elegida no filtra. Lo elegido se aplica con «Aceptar» (el botón del panel,
  que busca de nuevo); quitar la fecha con el ícono la vacía al momento. Sin
  `reestablecer`, no se ofrece el botón «Reestablecer».
-->
<template>
  <section class="controles" aria-label="Controles del calendario">
    <div class="controles__nav">
      <div class="flex items-center gap-1">
        <Button v-if="dias" severity="secondary" outlined size="small" class="tap-target" aria-label="Día anterior" v-tooltip.bottom="'Día anterior'" @click="store.mover(-1)">
          <template #icon><icon name="chevron-left" /></template>
        </Button>
        <DatePicker ref="selector" v-model="fecha" date-format="dd/mm/yy" :show-time="fechaYHora" hour-format="24" :step-minute="5" show-icon icon-display="input" :show-clear="vaciable" :placeholder="vaciable ? 'Cualquier fecha' : undefined" :class="fechaYHora ? 'w-[13.5rem]' : vaciable ? 'w-[11rem]' : 'w-[9.5rem]'" size="small" input-class="tabular-nums" :aria-label="fechaYHora ? 'Fecha y hora' : 'Fecha'" @hide="alCerrar">
          <template #clearicon>
            <icon name="close" class="p-datepicker-clear-icon" v-tooltip.top="'Quitar la fecha y la hora'" @click="quitar" />
          </template>
          <template v-if="fechaYHora" #footer>
            <div class="flex justify-end p-2"><Button label="Aceptar" size="small" @click="aceptar" /></div>
          </template>
        </DatePicker>
        <Button v-if="dias" severity="secondary" outlined size="small" class="tap-target" aria-label="Día siguiente" v-tooltip.bottom="'Día siguiente'" @click="store.mover(1)">
          <template #icon><icon name="chevron-right" /></template>
        </Button>
      </div>

      <Select v-if="dias && !grilla" v-model="store.dias" :options="OPCIONES_DIAS" option-label="l" option-value="v" size="small" class="w-[7.5rem]" aria-label="Días visibles" />

      <Select v-if="!grilla && !fechaYHora" v-model="store.hora" :options="horas" option-label="l" option-value="v" filter show-clear size="small" class="w-[9rem]" placeholder="Todas las horas" empty-message="Sin salidas" empty-filter-message="Ninguna" aria-label="Hora de salida">
        <template #dropdownicon><icon name="schedule-outline" /></template>
      </Select>

      <label v-if="ocupacion" class="flex items-center gap-2 text-sm">
        <ToggleSwitch v-model="store.verOcupacion" input-id="cal-ocupacion" />
        <span>Demanda</span>
      </label>
      <label v-if="ocupacion && store.verOcupacion" class="flex items-center gap-2 text-sm">
        <ToggleSwitch v-model="porciento" input-id="cal-porciento" />
        <span>En porciento</span>
      </label>

      <div v-if="puedeEliminar" class="controles__seleccion" role="group" aria-label="Selección">
        <Button :label="store.seleccionando ? 'Terminar' : 'Seleccionar'" size="small" :severity="store.seleccionando ? 'primary' : 'secondary'" :outlined="!store.seleccionando" :aria-pressed="store.seleccionando" @click="store.seleccionando ? store.salirDeSeleccion() : (store.seleccionando = true)">
          <template #icon><icon :name="store.seleccionando ? 'close' : 'check-box-outline'" class="mr-1" /></template>
        </Button>
        <Button v-if="store.seleccion.size" :label="`Eliminar (${store.seleccion.size})`" size="small" severity="danger" @click="emit('eliminar')">
          <template #icon><icon name="delete-outline" class="mr-1" /></template>
        </Button>
      </div>

      <Button v-if="reestablecer" severity="secondary" outlined size="small" class="tap-target" label="Reestablecer" @click="emit('hoy')">
        <template #icon><icon name="refresh" class="mr-1" /></template>
      </Button>

      <div v-if="$slots.default" class="controles__extra" :class="{ 'controles__extra--en-linea': extraEnLinea }"><slot /></div>
    </div>

    <div v-if="$slots.abajo" class="controles__abajo"><slot name="abajo" /></div>

    <div v-if="empresas && (store.opciones?.empresas.length ?? 0) > 1" class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Empresas">
      <button v-for="e in store.opciones?.empresas ?? []" :key="e.id" type="button" class="estado" :class="{ 'estado--activo': store.empresa === e.id }" :aria-pressed="store.empresa === e.id" @click="store.empresa = store.empresa === e.id ? null : e.id">
        <span class="estado__tono" :style="{ '--muestra': tonoEmpresa(e.color, 200), '--muestra-borde': tonoEmpresa(e.color, 400) }" aria-hidden="true" />
        {{ e.nombre }}
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { tonoEmpresa } from "@/core/empresa/color";
import { type Dias, diaConHora, horaElegida, horaMinuto } from "@/core/salida/calendario";
import { aDia, deDia } from "@/core/salida/filtro";
import { useCalendarioSalidasStore } from "./store";

const props = withDefaults(defineProps<{ dias?: boolean; grilla?: boolean; ocupacion?: boolean; seleccion?: boolean; empresas?: boolean; extraEnLinea?: boolean; vaciable?: boolean; fechaYHora?: boolean; reestablecer?: boolean }>(), { dias: true, grilla: false, ocupacion: true, seleccion: false, empresas: true, extraEnLinea: false, vaciable: false, fechaYHora: false, reestablecer: true });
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

/** Con `fechaYHora`, lo que el selector muestra: un borrador que «Aceptar» pasa al calendario. */
const borrador = ref<Date | null>(null);
/** Lo que el calendario tiene aplicado: sin fecha, o el día con su hora. */
const aplicado = (): Date | null => (sinFecha.value ? null : diaConHora(store.fecha, store.hora));
// Cuando cambia lo aplicado (también al aceptar), el borrador lo sigue.
watch([sinFecha, () => store.fecha, () => store.hora], () => {
  borrador.value = aplicado();
}, { immediate: true });

const fecha = computed<Date | null>({
  get: () => (props.fechaYHora ? borrador.value : sinFecha.value ? null : deDia(store.fecha)),
  set: (d) => {
    if (props.fechaYHora) {
      // Sin fecha aplicada, el primer día elegido empieza a las 00:00: el reloj del selector arranca en la hora actual, y sin tocarlo no filtra.
      borrador.value = d && !borrador.value && sinFecha.value ? diaConHora(aDia(d), null) : d;
      return;
    }
    if (!d) {
      if (props.vaciable) sinFecha.value = true;
      return;
    }
    sinFecha.value = false;
    store.irA(aDia(d));
  },
});

/** PrimeVue no ofrece cerrar el panel como método: su estado es `overlayVisible`. */
const selector = ref<{ overlayVisible: boolean } | null>(null);
function ocultar() {
  if (selector.value) selector.value.overlayVisible = false;
}
/** Cerrar sin «Aceptar» descarta lo elegido: el selector vuelve a lo aplicado. */
function alCerrar() {
  borrador.value = aplicado();
}
/** «Aceptar»: el día y la hora del borrador pasan al calendario, y el listado se busca de nuevo. */
function aceptar() {
  const d = borrador.value;
  if (d) {
    const elegida = horaElegida(d, store.hora);
    sinFecha.value = false;
    store.irA(aDia(d));
    if (elegida) store.hora = elegida;
  } else if (props.vaciable) {
    sinFecha.value = true;
    store.hora = null;
  }
  ocultar();
}
/** El ícono de quitar vacía la fecha (y la hora) al momento, sin esperar a «Aceptar». */
function quitar() {
  sinFecha.value = true;
  if (props.fechaYHora) store.hora = null;
}
/** Las horas con salidas en los días cargados, con cuántas hay («06:30 · 4»). */
const horas = computed(() => {
  const n = new Map<string, number>();
  for (const s of store.datos?.items ?? []) n.set(horaMinuto(s.fecha), (n.get(horaMinuto(s.fecha)) ?? 0) + 1);
  if (store.hora && !n.has(store.hora)) n.set(store.hora, 0);
  return [...n].sort(([a], [b]) => a.localeCompare(b)).map(([v, c]) => ({ v, l: `${v} · ${c}` }));
});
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
/* El color de la empresa, el del fondo de sus fichas (unos pasos más intenso para verse como muestra; rampa: se invierte sola). */
.estado__tono {
  width: 0.75rem;
  height: 0.75rem;
  flex: none;
  border: 1px solid var(--muestra-borde);
  border-radius: 0.2rem;
  background: var(--muestra);
}
.estado--activo {
  border-color: var(--p-primary-color);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
}
</style>
