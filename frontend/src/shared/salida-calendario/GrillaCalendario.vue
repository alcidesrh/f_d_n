<!--
  La grilla del calendario de salidas: un día por columna (la fecha elegida en
  medio y sutilmente resaltada; hoy, con su número en el color primario) y una
  fila por cada hora (`HH:MM`) con alguna salida en los días a la vista. En
  cada cruce, las salidas de esa hora una debajo de otra, como fichas con la
  ruta sobre el color de su empresa; con el interruptor «Demanda», también
  lo ocupado (asientos o porciento) y una barra de fondo que se llena con la
  ocupación. El alto de la fila lo da la celda con más salidas. Las
  columnas tienen un ancho fijo: son tantas como entran a lo ancho (lo mide
  la grilla, `store.caben`) y se reparten el sobrante. Una línea entre las
  filas marca el ahora. Las de días pasados se ven igual que las demás.

  Pulsar una ficha emite `abrir` (la pantalla ofrece sus acciones) o, en
  modo selección, la marca o desmarca. Al pasar sobre una ruta de la leyenda se atenúan las demás fichas;
  la ruta fijada deja solo sus salidas (y sus horas). `centrar()` lleva a la
  vista la línea del ahora (o la hora filtrada) y la columna de la fecha.
-->
<template>
  <div ref="marco" class="cal-marco" :class="{ 'cal-marco--cargando': store.cargando }">
    <div ref="scroller" class="cal" :class="{ 'cal--seleccion': store.seleccionando, 'cal--ajustada': store.dias === 'ajustar' }" :style="{ '--n': store.columnas.length, '--col': `${COLUMNA_REM}rem`, '--horas': `${HORAS_REM}rem` }" role="grid" :aria-rowcount="store.filas.length + 1" :aria-colcount="store.columnas.length + 1" :aria-multiselectable="store.seleccionando || undefined" aria-label="Calendario de salidas: días en columnas, horas en filas">
      <div role="row" class="cal__fila">
        <div class="cal__esquina" role="columnheader" aria-label="Hora"><icon name="schedule-outline" /></div>
        <div v-for="d in store.columnas" :key="d" role="columnheader" class="cal__dia" :class="claseDia(d)" :data-dia="d" :aria-current="d === ahora.dia ? 'date' : undefined" :aria-label="`${diaLargo(d)}: ${resumenDia(d)}`">
          <span class="cal__dia-nombre">{{ semana(d) }}</span>
          <span class="cal__dia-num">{{ numero(d) }}</span>
          <span class="cal__dia-resumen tabular-nums">{{ resumenDia(d) }}</span>
          <span v-if="conOcupacion" class="cal__dia-barra" aria-hidden="true"><span :style="{ width: `${porcientoDia(d)}%` }" /></span>
        </div>
      </div>

      <div v-for="(f, i) in store.filas" :key="f.hora" role="row" class="cal__fila" :class="{ 'cal__fila--ahora': i === filaAhora, 'cal__fila--ahora-fin': filaAhora === store.filas.length && i === store.filas.length - 1 }">
        <div role="rowheader" class="cal__hora tabular-nums" :class="{ 'cal__hora--elegida': f.hora === store.hora }">{{ f.hora }}</div>
        <div v-for="d in store.columnas" :key="d" role="gridcell" class="cal__celda" :class="claseDia(d)" :data-dia="d" :data-fila="i">
          <button v-for="s in f.celdas.get(d) ?? []" :key="s.id" type="button" class="chip" :class="claseChip(s)" :data-ruta="s.rutaId" :style="estiloChip(s)" :aria-label="etiquetaChip(s)" :aria-pressed="store.seleccionando ? store.seleccion.has(s.id) : undefined" @click="pulsar($event, s)">
            <span class="chip__ruta">{{ rutaCorta(s) }}</span>
            <span v-if="conOcupacion" class="chip__valor tabular-nums">{{ textoOcupacion(s, store.modo) }}</span>
          </button>
        </div>
      </div>

      <div v-if="vacio" role="row" class="cal__fila">
        <p role="gridcell" class="cal-vacio">No hay salidas en estos días con estos filtros.</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { tonoEmpresa } from "@/core/empresa/color";
import { detalleOcupacion, diasQueCaben, finDeSemana, fraccion, nivel, puntas, textoOcupacion, totales, ahoraEn } from "@/core/salida/calendario";
import { deDia, etiquetaEstado, horaDe } from "@/core/salida/filtro";
import type { SalidaCalendario } from "@/core/salida/types";
import { useCalendarioSalidasStore } from "./store";

/** Sin `ocupacion`, lo ocupado no se muestra aunque el interruptor esté encendido. */
const props = withDefaults(defineProps<{ ocupacion?: boolean }>(), { ocupacion: true });
const emit = defineEmits<{ abrir: [evento: MouseEvent, salida: SalidaCalendario] }>();

/** Ancho de cada día y de la columna de las horas, en rem. */
const COLUMNA_REM = 8.5;
const HORAS_REM = 4;
/** Lo que se aparta a lo ancho para el borde y la barra de desplazamiento vertical (px). */
const RESERVA_PX = 18;

const store = useCalendarioSalidasStore();
const marco = ref<HTMLElement | null>(null);
const scroller = ref<HTMLElement | null>(null);

const ahora = computed(() => ahoraEn(store.ahora));
/** Lo ocupado (relleno, número y nivel en cada ficha; total y barra en cada día): con el interruptor «Demanda». */
const conOcupacion = computed(() => props.ocupacion && store.verOcupacion);
/** La línea del ahora va encima de esta fila: la primera con una hora por venir (todas pasaron: debajo de la última). */
const filaAhora = computed(() => {
  const i = store.filas.findIndex((f) => f.hora > ahora.value.hora);
  return i < 0 ? store.filas.length : i;
});
const totalesDia = computed(() => {
  const porDia = new Map<string, SalidaCalendario[]>(store.columnas.map((d) => [d, []]));
  for (const f of store.filas) for (const [d, lista] of f.celdas) porDia.get(d)?.push(...lista);
  return new Map([...porDia].map(([d, lista]) => [d, totales(lista)]));
});
const vacio = computed(() => !!store.datos && !store.cargando && !store.filas.length);

const semana = (d: string) => new Intl.DateTimeFormat("es-GT", { weekday: "short" }).format(deDia(d)).replace(".", "");
const numero = (d: string) => new Intl.DateTimeFormat("es-GT", { day: "numeric", month: "short" }).format(deDia(d)).replace(".", "");
const diaLargo = (d: string) => new Intl.DateTimeFormat("es-GT", { weekday: "long", day: "numeric", month: "long" }).format(deDia(d));
/** La fila ya dice la hora: la ficha muestra la ruta («GUA → FLO»). */
const rutaCorta = (s: SalidaCalendario) => {
  const r = store.rutaPorId.get(s.rutaId);
  return r ? puntas(r) : `#${s.id}`;
};

function pulsar(evento: MouseEvent, s: SalidaCalendario) {
  if (store.seleccionando) store.alternarSeleccion(s.id);
  else emit("abrir", evento, s);
}

function porcientoDia(d: string): number {
  const t = totalesDia.value.get(d);
  return t?.capacidad ? Math.round((t.vendidos / t.capacidad) * 100) : 0;
}

/** «44 salidas» y, con la ocupación a la vista, «· 823 ocup.» o «· 61 %». */
function resumenDia(d: string): string {
  const t = totalesDia.value.get(d);
  if (!t?.salidas) return "Sin salidas";
  const salidas = `${t.salidas} ${t.salidas === 1 ? "salida" : "salidas"}`;
  if (!conOcupacion.value) return salidas;
  return `${salidas} · ${store.modo === "porciento" ? `${porcientoDia(d)} %` : `${t.vendidos} ocup.`}`;
}

function claseDia(d: string) {
  return {
    "cal--elegido": d === store.fecha,
    "cal--hoy": d === ahora.value.dia,
    "cal--finde": finDeSemana(d),
    "cal--pasado": d < ahora.value.dia,
  };
}

function claseChip(s: SalidaCalendario) {
  const n = conOcupacion.value ? nivel(s) : null;
  return [
    `chip--${s.estado}`,
    n ? `chip--${n}` : "",
    {
      "chip--atrasada": s.atrasada,
      "chip--atenuada": store.resaltadaEfectiva !== null && store.resaltadaEfectiva !== s.rutaId,
      "chip--seleccionada": store.seleccionando && store.seleccion.has(s.id),
    },
  ];
}

/** Con la ocupación a la vista, lo ocupado (`--f`); si la salida tiene empresa, su color para el fondo sin ocupar (`--vacio`). */
function estiloChip(s: SalidaCalendario): Record<string, string | number> {
  const estilo: Record<string, string | number> = { "--f": conOcupacion.value ? `${(fraccion(s) ?? 0) * 100}%` : "0%" };
  const color = s.empresaId !== null ? store.coloresEmpresa.get(s.empresaId) : undefined;
  if (color) estilo["--vacio"] = tonoEmpresa(color, 100);
  return estilo;
}

function etiquetaChip(s: SalidaCalendario): string {
  const r = store.rutaPorId.get(s.rutaId);
  const empresa = s.empresaId !== null ? store.empresas.get(s.empresaId) : null;
  return [horaDe(s.fecha), r ? `${r.nombre} (${puntas(r)})` : null, empresa, etiquetaEstado(s.estado).etiqueta, s.atrasada ? "atrasada" : null, conOcupacion.value ? detalleOcupacion(s) : null].filter(Boolean).join(", ");
}

/** Cuántos días caben a lo ancho (para «Los que quepan»). */
function medirAncho() {
  const el = marco.value;
  if (!el) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  store.caben = diasQueCaben(el.clientWidth - HORAS_REM * rem - RESERVA_PX, COLUMNA_REM * rem);
}

/**
 * La línea del ahora (sin hora filtrada) a media altura y la columna de la
 * fecha al centro del eje X, medidas sobre las celdas (las cabeceras son
 * pegajosas). Con una hora filtrada hay una sola fila: arriba.
 */
function centrar({ suave = false } = {}) {
  const el = scroller.value;
  if (!el) return;
  const esquina = el.querySelector<HTMLElement>(".cal__esquina");
  const alto = esquina?.offsetHeight ?? 0;
  const ancho = esquina?.offsetWidth ?? 0;
  const destino: ScrollToOptions = { top: 0, behavior: suave ? "smooth" : "auto" };
  const n = store.filas.length;
  if (!store.hora && n) {
    const celda = el.querySelector<HTMLElement>(`.cal__celda[data-fila="${Math.min(filaAhora.value, n - 1)}"]`);
    if (celda) destino.top = celda.offsetTop + (filaAhora.value < n ? 0 : celda.offsetHeight) - alto - (el.clientHeight - alto) / 2;
  }
  const columna = el.querySelector<HTMLElement>(`.cal__celda[data-dia="${store.fecha}"]`) ?? el.querySelector<HTMLElement>(`.cal__dia[data-dia="${store.fecha}"]`);
  if (columna) destino.left = columna.offsetLeft + columna.offsetWidth / 2 - (ancho + (el.clientWidth - ancho) / 2);
  el.scrollTo(destino);
}

let observador: ResizeObserver | null = null;
onMounted(() => {
  medirAncho();
  observador = new ResizeObserver(() => medirAncho());
  if (marco.value) observador.observe(marco.value);
});
onBeforeUnmount(() => observador?.disconnect());

defineExpose({ centrar });
</script>

<style scoped>
.cal-marco {
  position: relative;
  min-width: 0;
  transition: opacity 0.15s;
}
.cal-marco--cargando {
  opacity: 0.65;
}
/*
 * Días de ancho fijo (`--col`); con «Los que quepan» son los que entran y se
 * reparten el sobrante (a lo sumo el de dos columnas). Las filas, del alto de
 * su celda con más salidas.
 */
.cal {
  --linea: var(--p-content-border-color);
  position: relative;
  display: grid;
  grid-template-columns: var(--horas) repeat(var(--n), var(--col));
  grid-auto-rows: max-content;
  width: fit-content;
  max-width: 100%;
  /* El resto del alto de la ventana; `--cal-max` lo acota (cuando hay algo debajo). */
  max-height: min(var(--cal-max, 200rem), clamp(16rem, calc(100dvh - var(--cal-arriba, 16rem) - 1rem), 200rem));
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--linea);
  border-radius: var(--p-content-border-radius, 0.75rem);
  background: var(--p-content-background);
}
.cal--ajustada {
  grid-template-columns: var(--horas) repeat(var(--n), minmax(var(--col), 1fr));
  width: auto;
}
/* Las filas no son cajas: sus celdas son de la grilla. */
.cal__fila {
  display: contents;
}

/* Cabeceras pegajosas: los días arriba, las horas a la izquierda. */
/* Capas: fichas (1–2) < línea del ahora (3) < horas (4) < días (5) < esquina (6). */
.cal__esquina,
.cal__dia {
  position: sticky;
  top: 0;
  z-index: 5;
  background: var(--p-content-background);
  border-bottom: 1px solid var(--linea);
}
.cal__esquina {
  left: 0;
  z-index: 6;
  display: grid;
  place-items: center;
  border-right: 1px solid var(--linea);
  color: var(--p-text-muted-color);
}

.cal__dia {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-content: start;
  align-items: baseline;
  gap: 0 0.35rem;
  min-width: 0;
  padding: 0.45rem 0.55rem 0.4rem;
  border-left: 1px solid var(--linea);
  color: var(--p-text-color);
}
.cal__dia-nombre {
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}
.cal__dia-num {
  font-size: 0.95rem;
  font-weight: 650;
}
.cal__dia-resumen {
  grid-column: 1 / -1;
  overflow: hidden;
  color: var(--p-text-muted-color);
  font-size: 0.75rem;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cal__dia-barra {
  grid-column: 1 / -1;
  height: 3px;
  margin-top: 0.3rem;
  overflow: hidden;
  border-radius: 999px;
  background: var(--p-surface-200);
}
.cal__dia-barra > span {
  display: block;
  height: 100%;
  border-radius: inherit;
  background: var(--p-primary-color);
}
.cal__dia.cal--hoy {
  & > .cal__dia-num {
    color: var(--p-primary-color);
    font-size: 1.3rem;
  }
  & > .cal__dia-nombre,
  & > .cal__dia-resumen {
    font-weight: 700;
    color: var(--p-surface-800);
  }
}
/* La fecha elegida, en medio: un tinte suave y una raya arriba. */
.cal__dia.cal--elegido {
  background: color-mix(in srgb, var(--p-primary-color) 9%, var(--p-content-background));
  box-shadow: inset 0 2px 0 var(--p-primary-color);
}

.cal__hora {
  position: sticky;
  left: 0;
  z-index: 4;
  padding: 0.4rem 0.5rem;
  border-right: 1px solid var(--linea);
  border-bottom: 1px solid var(--linea);
  background: var(--p-content-background);
  color: var(--p-text-muted-color);
  font-size: 0.8rem;
  font-weight: 600;
  text-align: right;
}
.cal__hora--elegida {
  color: var(--p-primary-color);
}

.cal__celda {
  position: relative;
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 0.25rem;
  padding: 0.25rem;
  border-bottom: 1px solid var(--linea);
  border-left: 1px solid var(--linea);
}
.cal__celda.cal--finde {
  background: color-mix(in srgb, var(--p-surface-500) 5%, transparent);
}
.cal__celda.cal--elegido {
  background: color-mix(in srgb, var(--p-primary-color) 4%, transparent);
}

/* El ahora: una línea entre las filas, fina en todos los días y marcada en el de hoy y en la hora. */
.cal__fila--ahora > .cal__hora::before,
.cal__fila--ahora > .cal__celda::before,
.cal__fila--ahora-fin > .cal__hora::after,
.cal__fila--ahora-fin > .cal__celda::after {
  position: absolute;
  z-index: 3;
  right: 0;
  left: 0;
  border-top: 1px dashed color-mix(in srgb, var(--p-red-500) 45%, transparent);
  content: "";
  pointer-events: none;
}
.cal__fila--ahora > ::before {
  top: -1px;
}
.cal__fila--ahora-fin > ::after {
  bottom: -1px;
}
.cal__fila--ahora > .cal__hora::before,
.cal__fila--ahora > .cal--hoy::before,
.cal__fila--ahora-fin > .cal__hora::after,
.cal__fila--ahora-fin > .cal--hoy::after {
  border-top: 2px solid var(--p-red-500);
}
.cal__fila--ahora > .cal__hora,
.cal__fila--ahora-fin > .cal__hora {
  color: var(--p-red-500);
}

/*
 * Ficha de una salida: en la paleta `surface` (la de cada ruta se distingue
 * por su nombre, no por el color), con el fondo sin ocupar teñido tenue con
 * el color de su empresa (`--vacio`, el paso 100 de su rampa, en `estiloChip`).
 * La paleta se invierte sola en modo oscuro. El fondo se llena de izquierda a
 * derecha con la ocupación (`--f`).
 */
.chip {
  --borde: var(--p-surface-500);
  --lleno: var(--p-emerald-200);
  --vacio: var(--p-surface-50);
  --tinta: var(--p-surface-800);
  position: relative;
  z-index: 1;
  display: flex;
  width: 100%;
  min-width: 0;
  align-items: baseline;
  justify-content: space-between;
  gap: 0.3rem;
  padding: 0.1rem 0.5rem;
  border: 1px solid color-mix(in srgb, var(--borde) 45%, transparent);
  /*border-left: 3px solid var(--borde);*/
  border-radius: 0.35rem;
  background: linear-gradient(to right, var(--lleno) var(--f), var(--vacio) var(--f));
  color: var(--tinta);
  font: inherit;
  font-size: 0.75rem;
  line-height: 1.35;
  text-align: left;
  cursor: pointer;
  transition:
    opacity 0.15s,
    transform 0.1s,
    box-shadow 0.15s;
}
.chip:hover,
.chip:focus-visible {
  z-index: 2;
  box-shadow: 0 2px 8px -2px color-mix(in srgb, var(--borde) 60%, transparent);
  transform: translateY(-1px);
}
.chip:focus-visible {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 1px;
}
.chip__ruta {
  min-width: 0;
  overflow: hidden;
  font-weight: 500;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.chip__valor {
  flex: none;
  font-weight: 600;
}
.chip--atenuada {
  opacity: 0.18;
}
/* Modo selección: las marcadas, con el color primario. */
.cal--seleccion .chip {
  cursor: copy;
}
.chip--seleccionada {
  --borde: var(--p-primary-color);
  outline: 2px solid var(--p-primary-color);
  outline-offset: 1px;
  opacity: 1;
}
/* Llena: el número en negrita sobre el borde completo. */
.chip--llena {
  border-color: var(--borde);
}
.chip--abordando {
  border-style: dashed;
  border-left-style: solid;
}
/* En ruta: un punto que late. */
.chip--iniciada::after,
.chip--atrasada::after {
  position: absolute;
  top: -3px;
  right: -3px;
  width: 7px;
  height: 7px;
  border: 1px solid var(--p-content-background);
  border-radius: 999px;
  background: var(--c-success);
  content: "";
}
.chip--iniciada::after {
  animation: latir 1.6s ease-in-out infinite;
}
.chip--atrasada::after {
  background: var(--c-warning);
}
.chip--cancelada.chip--atenuada {
  opacity: 0.15;
}
.chip--cancelada {
  background: repeating-linear-gradient(135deg, var(--vacio) 0 4px, transparent 4px 8px);
  opacity: 0.6;
  text-decoration: line-through;
}
@keyframes latir {
  50% {
    transform: scale(1.35);
    opacity: 0.6;
  }
}
@media (prefers-reduced-motion: reduce) {
  .chip--iniciada::after {
    animation: none;
  }
  .chip {
    transition: none;
  }
}

/* Sin salidas: una fila de lado a lado con el aviso. */
.cal-vacio {
  grid-column: 1 / -1;
  margin: 0;
  padding: 2.5rem 1rem;
  color: var(--p-text-muted-color);
  font-size: 0.85rem;
  text-align: center;
}
</style>
