<!--
  Mapa del bus visto desde arriba (ADR-019): una carrocería por planta con la
  rejilla del croquis. Es solo presentación y sirve a todos los usos:

  - edición del bus: `celdas-vacias` + slot `celda` (el editor pinta cada celda);
  - ocupación de un salida: `estado` (ocupado/disponible por asiento);
  - selección de asientos (taquilla, venta en línea): `interactivo` + `@asiento`;
  - detalle de un asiento ocupado (solo personal): `inspeccionable` + `@ocupado`;
  - `tablero`: el bus como en la pantalla de un auto moderno (ruedas, luces,
    pasillo iluminado), con los ocupados como personas sentadas y, si es
    interactivo, un pasajero que camina de la puerta al asiento al elegirlo y de
    vuelta al soltarlo (`despedir` lo hace salir al anular su boleto).

  El croquis no sabe de ventas: el estado de cada asiento lo da quien lo usa.
-->
<template>
  <div class="bm" :class="[`bm--${orientacion}`, `bm--${tamano}`, { 'bm--tablero': tablero }]" :data-orientacion="orientacion">
    <section v-for="planta in plantasVisibles" :key="planta" class="bm-planta" :aria-label="nombrePlanta(planta)">
      <header v-if="conEtiquetas" class="bm-planta__head">
        <slot name="planta-cabecera" :planta="planta" :nombre="nombrePlanta(planta)">
          <span class="bm-planta__name">{{ nombrePlanta(planta) }}</span>
          <span class="bm-planta__count">{{ asientosEn(planta) }} asientos</span>
        </slot>
      </header>

      <div class="bm-bus">
        <span class="bm-bus__glass" aria-hidden="true" />
        <template v-if="tablero">
          <span v-for="r in RUEDAS" :key="r" class="bm-bus__rueda" :class="`bm-bus__rueda--${r}`" aria-hidden="true" />
          <span v-for="l in LUCES" :key="l" class="bm-bus__luz" :class="`bm-bus__luz--${l}`" aria-hidden="true" />
        </template>
        <div :ref="(el) => fijarRejilla(planta, el)" class="bm-grid" :style="estiloRejilla(planta)">
          <span v-for="columna in pasillos[planta]" :key="`pasillo-${columna}`" class="bm-aisle" :style="estiloPasillo(planta, columna)" aria-hidden="true" data-pasillo />
          <component :is="esBoton(celda.elemento) ? 'button' : 'div'" v-for="celda in celdasDe(planta)" :key="celda.clave" class="bm-cell" :class="claseCelda(celda.elemento)" :style="estiloCelda(planta, celda)" :data-celda="celda.clave" :data-planta="celda.planta" :data-fila="celda.fila" :data-columna="celda.columna" v-bind="atributosCelda(celda.elemento)" @click="onClick(celda, $event)">
            <slot name="celda" v-bind="celda">
              <SeatGlyph v-if="celda.elemento && celda.elemento.tipo === 'asiento'" :clase="celda.elemento.clase" :numero="celda.elemento.numero" :estado="estadoVisual(celda.elemento)" :persona="conPersona(celda.elemento)" :class="{ 'seat--tablero': tablero }" :rotacion="rotacion" :con-numero="tamano !== 'xs'" />
              <SignalGlyph v-else-if="celda.elemento" :tipo="celda.elemento.tipo" :rotacion="rotacion" :espejo="esIzquierda(planta, celda.elemento)" />
            </slot>
          </component>
        </div>
      </div>

      <slot name="planta-pie" :planta="planta" />
    </section>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, reactive, watch } from "vue";
import { celda as claveCelda, columnasPasillo, esAsiento, indexar, plantasDe, rejillas } from "@/core/croquis/model";
import { ESTADOS_NO_SELECCIONABLES } from "@/core/croquis/types";
import type { AsientoCroquis, ElementoCroquis, EstadoAsiento, Posicion, Rejilla } from "@/core/croquis/types";
import SeatGlyph from "./SeatGlyph.vue";
import SignalGlyph from "./SignalGlyph.vue";
import { animarPasajero, camino, pasos, reducirMovimiento, type Pasajero, type Punto } from "./recorrido";
import "./busMap.css";

export interface CeldaMapa extends Posicion {
  clave: string;
  elemento: ElementoCroquis | null;
}

const props = withDefaults(
  defineProps<{
    elementos: readonly ElementoCroquis[];
    /** Plantas a pintar (por defecto, las que tienen elementos). */
    plantas?: readonly number[];
    /** Rejilla por planta; por defecto la mínima que contiene los elementos. */
    rejilla?: Record<number, Rejilla>;
    /** `vertical`: frente arriba. `horizontal`: frente a la izquierda. */
    orientacion?: "vertical" | "horizontal";
    tamano?: "xs" | "sm" | "md" | "lg";
    /** Estado con el que se pinta cada asiento (venta, ocupación, …). */
    estado?: (asiento: AsientoCroquis) => EstadoAsiento | undefined;
    /** Asientos como botones (`@asiento`); los ocupados/reservados/bloqueados quedan deshabilitados. */
    interactivo?: boolean;
    /** Los asientos ocupados/reservados son botones que emiten `@ocupado` (detalle para el personal). */
    inspeccionable?: boolean;
    /** Pinta también las celdas vacías (editor). */
    celdasVacias?: boolean;
    /** Cabecera por planta; por defecto solo si hay más de una. */
    etiquetas?: boolean;
    /** Estética de tablero de auto, ocupados como personas y pasajeros que caminan. */
    tablero?: boolean;
  }>(),
  {
    plantas: undefined,
    rejilla: undefined,
    orientacion: "vertical",
    tamano: "md",
    estado: undefined,
    interactivo: false,
    inspeccionable: false,
    celdasVacias: false,
    etiquetas: undefined,
    tablero: false,
  },
);

const emit = defineEmits<{
  asiento: [asiento: AsientoCroquis];
  celda: [celda: CeldaMapa];
  ocupado: [asiento: AsientoCroquis, evento: MouseEvent];
}>();

const plantasVisibles = computed(() => props.plantas ?? plantasDe(props.elementos));
const rejillasPorPlanta = computed(() => props.rejilla ?? rejillas(props.elementos, {}, plantasVisibles.value));
const porCelda = computed(() => indexar(props.elementos));
const conEtiquetas = computed(() => props.etiquetas ?? plantasVisibles.value.length > 1);
const rotacion = computed(() => (props.orientacion === "horizontal" ? -90 : 0));

const pasillos = computed(() => Object.fromEntries(plantasVisibles.value.map((planta) => [planta, columnasPasillo(props.elementos, planta, rejillaDe(planta))])));

function rejillaDe(planta: number): Rejilla {
  return rejillasPorPlanta.value[planta] ?? { filas: 1, columnas: 5 };
}

function nombrePlanta(planta: number): string {
  if (plantasVisibles.value.length === 1 && planta === 1) return "Planta única";
  return planta === 1 ? "Planta baja" : "Planta alta";
}

const asientosEn = (planta: number) => props.elementos.filter((e) => e.planta === planta && esAsiento(e)).length;

function celdasDe(planta: number): CeldaMapa[] {
  if (!props.celdasVacias) {
    return props.elementos.filter((e) => e.planta === planta).map((e) => ({ clave: claveCelda(e), planta, fila: e.fila, columna: e.columna, elemento: e }));
  }
  const { filas, columnas } = rejillaDe(planta);
  const celdas: CeldaMapa[] = [];
  for (let fila = 1; fila <= filas; fila++) {
    for (let columna = 1; columna <= columnas; columna++) {
      const clave = claveCelda({ planta, fila, columna });
      celdas.push({ clave, planta, fila, columna, elemento: porCelda.value.get(clave) ?? null });
    }
  }
  return celdas;
}

// Geometría: (fila, columna) del croquis → (fila, columna) de la rejilla CSS.
function estiloRejilla(planta: number) {
  const { filas, columnas } = rejillaDe(planta);
  const [cols, rows] = props.orientacion === "horizontal" ? [filas, columnas] : [columnas, filas];
  return {
    gridTemplateColumns: `repeat(${cols}, var(--bm-cell))`,
    gridTemplateRows: `repeat(${rows}, var(--bm-cell))`,
  };
}

function posicionCss(planta: number, p: Posicion) {
  const { columnas } = rejillaDe(planta);
  return props.orientacion === "horizontal" ? { gridColumn: p.fila, gridRow: columnas + 1 - p.columna } : { gridColumn: p.columna, gridRow: p.fila };
}

const estiloCelda = (planta: number, p: Posicion) => posicionCss(planta, p);

function estiloPasillo(planta: number, columna: number) {
  const { filas } = rejillaDe(planta);
  const base = posicionCss(planta, { planta, fila: 1, columna });
  return props.orientacion === "horizontal" ? { gridRow: base.gridRow, gridColumn: `1 / span ${filas}` } : { gridColumn: base.gridColumn, gridRow: `1 / span ${filas}` };
}

/** La señal está en la mitad izquierda del bus (una puerta se dibuja en ese costado). */
const esIzquierda = (planta: number, e: ElementoCroquis) => e.columna <= rejillaDe(planta).columnas / 2;

// Estado e interacción ------------------------------------------------------
const estadoDe = (a: AsientoCroquis): EstadoAsiento => props.estado?.(a) ?? "disponible";

const noSeleccionable = (a: AsientoCroquis) => ESTADOS_NO_SELECCIONABLES.includes(estadoDe(a));

/** Con alguien dentro (vendido, reservado, cortesía…): no libre, ni elegido, ni bloqueado. */
const esLibre = (e: EstadoAsiento) => e === "disponible" || e === "seleccionado" || e === "bloqueado" || e.startsWith("recomendado-");
const esOcupado = (a: AsientoCroquis) => !esLibre(estadoDe(a));

const esBoton = (e: ElementoCroquis | null): e is AsientoCroquis => !!e && esAsiento(e) && (props.interactivo || (props.inspeccionable && esOcupado(e)));

/** Un ocupado se abre (detalle) en vez de deshabilitarse. */
const seInspecciona = (a: AsientoCroquis) => props.inspeccionable && esOcupado(a);

const ETIQUETA_ESTADO: Record<EstadoAsiento, string> = {
  disponible: "disponible",
  "recomendado-ocupado": "disponible, recomendado para este tramo (vendido en estación)",
  "recomendado-ocupado-web": "disponible, recomendado para este tramo (vendido en la página)",
  "recomendado-ocupado-agencia": "disponible, recomendado para este tramo (vendido por agencia)",
  "recomendado-cortesia": "disponible, recomendado para este tramo (cortesía)",
  "recomendado-voucher": "disponible, recomendado para este tramo (voucher)",
  "recomendado-reservado": "disponible, recomendado para este tramo (reservado)",
  ocupado: "ocupado",
  "ocupado-web": "vendido en la página",
  "ocupado-agencia": "vendido por agencia",
  cortesia: "cortesía",
  voucher: "voucher",
  seleccionado: "seleccionado",
  reservado: "reservado",
  bloqueado: "bloqueado",
};

function etiqueta(e: ElementoCroquis): string {
  if (!esAsiento(e)) return e.tipo === "chofer" ? "Chofer" : "Puerta";
  const estado = props.estado ? `, ${ETIQUETA_ESTADO[estadoDe(e)]}` : "";
  return `Asiento ${e.numero}, clase ${e.clase}${estado}`;
}

function atributosCelda(e: ElementoCroquis | null) {
  if (!e) return {};
  if (esBoton(e)) {
    return {
      type: "button",
      disabled: noSeleccionable(e) && !seInspecciona(e),
      "aria-pressed": estadoDe(e) === "seleccionado",
      "aria-label": etiqueta(e),
      title: etiqueta(e),
      // Para abrir un asiento desde fuera (el detalle de un boleto enlazado).
      "data-asiento": e.tipo === "asiento" ? (e.id ?? undefined) : undefined,
    };
  }
  return { role: "img", "aria-label": etiqueta(e), title: etiqueta(e) };
}

function claseCelda(e: ElementoCroquis | null) {
  if (!e) return "bm-cell--vacia";
  return [`bm-cell--${e.tipo}`, esBoton(e) ? "bm-cell--boton" : ""];
}

function onClick(celda: CeldaMapa, evento: MouseEvent) {
  emit("celda", celda);
  const e = celda.elemento;
  if (!esBoton(e)) return;
  if (seInspecciona(e)) emit("ocupado", e, evento);
  else if (!noSeleccionable(e)) {
    const antes = estadoDe(e);
    emit("asiento", e);
    if (props.tablero) void nextTick(() => alCambiarSeleccion(e, antes));
  }
}

// Tablero: personas sentadas y pasajeros que caminan -------------------------
const RUEDAS = ["di", "dd", "ti", "td"] as const;
const LUCES = ["faro-i", "faro-d", "piloto-i", "piloto-d"] as const;

/** Estados con alguien en el asiento (lo elegido ya cuenta: el pasajero se sentó). */
const tienePersona = (e: EstadoAsiento) => e === "seleccionado" || !esLibre(e);

/** Asientos con un pasajero en camino hacia ellos: el asiento espera vacío. */
const llegando = reactive(new Set<number>());
/** Asientos que se vaciaron (anulación) antes de que la ocupación lo diga. */
const vaciando = reactive(new Set<number>());
/** Quien camina, por asiento: otro clic sobre el mismo asiento lo desvanece. */
const caminando = new Map<number, Pasajero>();
/** El último estado ocupado de cada asiento: el color de quien sale al anular. */
const ultimoOcupado = new Map<number, EstadoAsiento>();

function estadoVisual(a: AsientoCroquis): EstadoAsiento {
  return a.id != null && vaciando.has(a.id) ? "disponible" : estadoDe(a);
}

function conPersona(a: AsientoCroquis): boolean {
  if (!props.tablero) return false;
  if (a.id != null && (llegando.has(a.id) || vaciando.has(a.id))) return false;
  return tienePersona(estadoDe(a));
}

watch(
  () => (props.tablero ? props.elementos.filter(esAsiento).map((a) => [a.id, estadoDe(a)] as const) : []),
  (estados) => {
    for (const [id, estado] of estados) {
      if (id == null) continue;
      if (estado !== "seleccionado" && !esLibre(estado)) ultimoOcupado.set(id, estado);
      // La ocupación ya lo dice libre: el asiento deja de fingirse vacío.
      if (vaciando.has(id) && esLibre(estado) && !caminando.has(id)) vaciando.delete(id);
    }
  },
  { immediate: true },
);

const rejillasDom = new Map<number, HTMLElement>();
function fijarRejilla(planta: number, el: unknown) {
  if (el instanceof HTMLElement) rejillasDom.set(planta, el);
  else rejillasDom.delete(planta);
}

const centro = (el: HTMLElement): Punto => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 });

/** Puntos del recorrido de la puerta (la más cercana de su planta) al asiento, por el pasillo más cercano. */
function recorridoHasta(a: AsientoCroquis): { capa: HTMLElement; puntos: Punto[]; celda: number } | null {
  const capa = rejillasDom.get(a.planta);
  const destino = capa?.querySelector<HTMLElement>(`[data-celda="${claveCelda(a)}"]`);
  if (!capa || !destino) return null;
  const asiento = centro(destino);
  const horizontal = props.orientacion === "horizontal";
  const puertas = props.elementos.filter((e) => e.tipo === "puerta" && e.planta === a.planta);
  const puerta = puertas.sort((x, y) => Math.hypot(x.fila - a.fila, x.columna - a.columna) - Math.hypot(y.fila - a.fila, y.columna - a.columna))[0];
  const celdaPuerta = puerta ? capa.querySelector<HTMLElement>(`[data-celda="${claveCelda(puerta)}"]`) : null;
  const transversal = (p: Punto) => (horizontal ? p.y : p.x);
  const pasillos = [...capa.querySelectorAll<HTMLElement>("[data-pasillo]")].map((el) => (horizontal ? el.offsetTop + el.offsetHeight / 2 : el.offsetLeft + el.offsetWidth / 2));
  const pasillo = pasillos.sort((x, y) => Math.abs(x - transversal(asiento)) - Math.abs(y - transversal(asiento)))[0] ?? null;
  // Sin puerta en la planta (la alta): se llega por el frente del pasillo, como por la escalera.
  const inicio: Punto = celdaPuerta ? centro(celdaPuerta) : horizontal ? { x: 0, y: pasillo ?? asiento.y } : { x: pasillo ?? asiento.x, y: 0 };
  return { capa, puntos: camino(inicio, asiento, pasillo, horizontal), celda: destino.offsetWidth };
}

/** Color de quien camina: el fuerte del estado del asiento. */
const COLOR_PASAJERO: Partial<Record<EstadoAsiento, string>> = {
  seleccionado: "var(--p-blue-600)",
  ocupado: "var(--bm-occupied-stroke)",
  "ocupado-web": "var(--bm-sold-web-stroke)",
  "ocupado-agencia": "var(--bm-sold-agency-stroke)",
  reservado: "var(--bm-reserved)",
  cortesia: "var(--bm-courtesy-stroke)",
  voucher: "var(--bm-voucher-stroke)",
};

function caminar(a: AsientoCroquis, entra: boolean, estado: EstadoAsiento): boolean {
  if (a.id == null || reducirMovimiento()) return false;
  const r = recorridoHasta(a);
  if (!r) return false;
  const puntos = entra ? r.puntos : [...r.puntos].reverse();
  const frente = props.orientacion === "horizontal" ? -90 : 0;
  const { pasos: recorrido, largo } = pasos(puntos, frente, r.celda * 0.35, { alInicio: !entra, alFinal: entra });
  const pasajero = animarPasajero(r.capa, recorrido, { entra, celda: r.celda, largo, color: COLOR_PASAJERO[estado] ?? COLOR_PASAJERO.ocupado! });
  if (!pasajero) return false;
  const id = a.id;
  caminando.set(id, pasajero);
  void pasajero.terminado.then(() => {
    if (caminando.get(id) !== pasajero) return;
    caminando.delete(id);
    llegando.delete(id);
    if (vaciando.has(id) && esLibre(estadoDe(a))) vaciando.delete(id);
  });
  return true;
}

/** Tras un clic: si quedó elegido, el pasajero entra; si se soltó, se levanta y sale. */
function alCambiarSeleccion(a: AsientoCroquis, antes: EstadoAsiento) {
  if (a.id == null) return;
  const ahora = estadoDe(a);
  if ((antes === "seleccionado") === (ahora === "seleccionado")) return;
  const enCamino = caminando.get(a.id);
  if (enCamino) {
    caminando.delete(a.id);
    llegando.delete(a.id);
    enCamino.quitar();
    // Iba entrando y se soltó: no llegó a sentarse, no hay nadie que se levante.
    if (ahora !== "seleccionado") return;
  }
  if (ahora === "seleccionado") {
    llegando.add(a.id);
    if (!caminar(a, true, "seleccionado")) llegando.delete(a.id);
  } else {
    caminar(a, false, "seleccionado");
  }
}

/**
 * Los pasajeros de estos asientos se levantan y salen por la puerta (se anuló
 * su boleto). El asiento se ve libre desde ya, aunque la ocupación llegue después.
 */
function despedir(asientos: readonly number[]) {
  if (!props.tablero) return;
  for (const id of asientos) {
    const a = props.elementos.find((e): e is AsientoCroquis => esAsiento(e) && e.id === id);
    if (!a) continue;
    const estado = ultimoOcupado.get(id) ?? "ocupado";
    caminando.get(id)?.quitar();
    caminando.delete(id);
    llegando.delete(id);
    vaciando.add(id);
    if (!caminar(a, false, estado) && esLibre(estadoDe(a))) vaciando.delete(id);
  }
  // Si la ocupación nunca lo libera (otro error), el asiento vuelve a lo que diga.
  window.setTimeout(() => asientos.forEach((id) => !caminando.has(id) && vaciando.delete(id)), 8000);
}

onBeforeUnmount(() => {
  for (const p of caminando.values()) p.quitar();
  caminando.clear();
});

defineExpose({ despedir });
</script>

<style scoped>
.bm {
  --bm-cell: 2.45rem;
  --bm-gap: 0.3rem;
  display: flex;
  flex-wrap: wrap;
  gap: calc(var(--bm-cell) * 0.8);
  align-items: flex-start;
}
.bm--xs {
  --bm-cell: 0.72rem;
  --bm-gap: 0.1rem;
}
.bm--sm {
  --bm-cell: 1.3rem;
  --bm-gap: 0.16rem;
}
.bm--lg {
  --bm-cell: 3rem;
  --bm-gap: 0.38rem;
}
.bm--horizontal {
  flex-direction: column;
}

.bm-planta {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  min-width: 0;
}
.bm-planta__head {
  display: flex;
  align-items: baseline;
  gap: 0.5rem;
  font-size: 0.8rem;
  padding-inline: 0.25rem;
}
.bm-planta__name {
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--p-text-color);
}
.bm-planta__count {
  color: var(--p-text-muted-color);
}

/* Carrocería --------------------------------------------------------------- */
.bm-bus {
  --r-front: calc(var(--bm-cell) * 0.95);
  --r-rear: calc(var(--bm-cell) * 0.32);
  --pad: calc(var(--bm-cell) * 0.42);
  position: relative;
  width: max-content;
  padding: calc(var(--bm-cell) * 0.95) var(--pad) var(--pad);
  border-radius: var(--r-front) var(--r-front) var(--r-rear) var(--r-rear);
  background: linear-gradient(180deg, var(--bm-hull), var(--bm-floor) 30%);
  border: 1px solid var(--bm-hull-border);
  box-shadow:
    0 1px 0 color-mix(in srgb, white 40%, transparent) inset,
    0 10px 28px -18px color-mix(in srgb, var(--p-text-color) 55%, transparent);
}
.bm--horizontal .bm-bus {
  padding: var(--pad) var(--pad) var(--pad) calc(var(--bm-cell) * 0.95);
  border-radius: var(--r-front) var(--r-rear) var(--r-rear) var(--r-front);
  background: linear-gradient(90deg, var(--bm-hull), var(--bm-floor) 30%);
}
.bm-bus__glass {
  position: absolute;
  left: 14%;
  right: 14%;
  top: calc(var(--bm-cell) * 0.2);
  height: calc(var(--bm-cell) * 0.3);
  border-radius: calc(var(--bm-cell) * 0.5) calc(var(--bm-cell) * 0.5) calc(var(--bm-cell) * 0.12) calc(var(--bm-cell) * 0.12);
  background: linear-gradient(180deg, var(--bm-glass), transparent 140%);
  border: 1px solid color-mix(in srgb, var(--bm-glass) 70%, var(--bm-hull-border));
}
.bm--horizontal .bm-bus__glass {
  top: 14%;
  bottom: 14%;
  left: calc(var(--bm-cell) * 0.2);
  right: auto;
  width: calc(var(--bm-cell) * 0.3);
  height: auto;
  border-radius: calc(var(--bm-cell) * 0.5) calc(var(--bm-cell) * 0.12) calc(var(--bm-cell) * 0.12) calc(var(--bm-cell) * 0.5);
  background: linear-gradient(90deg, var(--bm-glass), transparent 140%);
}

/* Rejilla ------------------------------------------------------------------ */
.bm-grid {
  position: relative;
  display: grid;
  gap: var(--bm-gap);
}
.bm-aisle {
  justify-self: center;
  width: 0;
  border-left: 1.5px dashed var(--bm-aisle);
  pointer-events: none;
}
.bm--horizontal .bm-aisle {
  justify-self: stretch;
  align-self: center;
  width: auto;
  height: 0;
  border-left: 0;
  border-top: 1.5px dashed var(--bm-aisle);
}
.bm-cell {
  position: relative;
  display: grid;
  place-items: stretch;
  width: var(--bm-cell);
  height: var(--bm-cell);
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
}
.bm-cell--boton {
  cursor: pointer;
  border-radius: calc(var(--bm-cell) * 0.2);
  transition: transform 0.15s var(--ease, ease);
}
.bm-cell--boton:not(:disabled):hover {
  transform: translateY(-1px) scale(1.05);
}
.bm-cell--boton:disabled {
  cursor: not-allowed;
}
/* Tablero: el bus como en la pantalla de un auto moderno ------------------- */
.bm--tablero {
  /* Aire para las ruedas, que asoman de la carrocería. */
  padding-inline: calc(var(--bm-cell) * 0.18);
}
.bm--tablero .bm-bus {
  isolation: isolate;
  background: linear-gradient(180deg, color-mix(in srgb, var(--p-primary-color) 7%, var(--p-content-background)), var(--p-content-background) calc(var(--bm-cell) * 2.4));
  border-color: color-mix(in srgb, var(--p-primary-color) 24%, var(--bm-hull-border));
  box-shadow:
    0 1px 0 color-mix(in srgb, var(--p-content-background) 70%, transparent) inset,
    0 0 0 4px color-mix(in srgb, var(--p-primary-color) 5%, transparent),
    0 24px 44px -30px color-mix(in srgb, var(--p-primary-color) 70%, transparent);
}
.bm--tablero.bm--horizontal .bm-bus {
  background: linear-gradient(90deg, color-mix(in srgb, var(--p-primary-color) 7%, var(--p-content-background)), var(--p-content-background) calc(var(--bm-cell) * 2.4));
}
.bm--tablero .bm-bus__glass {
  background: linear-gradient(180deg, color-mix(in srgb, var(--p-sky-400, #38bdf8) 45%, var(--p-content-background)), transparent 150%);
  border-color: color-mix(in srgb, var(--p-sky-500, #0ea5e9) 35%, transparent);
}
.bm--tablero.bm--horizontal .bm-bus__glass {
  background: linear-gradient(90deg, color-mix(in srgb, var(--p-sky-400, #38bdf8) 45%, var(--p-content-background)), transparent 150%);
}
/* Pasillo: una franja de luz tenue en vez de la línea punteada. */
.bm--tablero .bm-aisle {
  width: 2px;
  border: 0;
  border-radius: 1px;
  background: linear-gradient(180deg, transparent, color-mix(in srgb, var(--p-primary-color) 30%, transparent) 12%, color-mix(in srgb, var(--p-primary-color) 30%, transparent) 88%, transparent);
}
.bm--tablero.bm--horizontal .bm-aisle {
  width: auto;
  height: 2px;
  background: linear-gradient(90deg, transparent, color-mix(in srgb, var(--p-primary-color) 30%, transparent) 12%, color-mix(in srgb, var(--p-primary-color) 30%, transparent) 88%, transparent);
}
/* Ruedas: asoman bajo la carrocería, en los dos ejes. */
.bm-bus__rueda {
  --ancho: calc(var(--bm-cell) * 0.24);
  --largo: calc(var(--bm-cell) * 0.95);
  position: absolute;
  z-index: -1;
  width: var(--ancho);
  height: var(--largo);
  border-radius: calc(var(--ancho) * 0.45);
  background: color-mix(in srgb, var(--p-text-color) 62%, var(--p-content-background));
}
.bm-bus__rueda--di,
.bm-bus__rueda--ti {
  left: calc(var(--ancho) * -0.6);
}
.bm-bus__rueda--dd,
.bm-bus__rueda--td {
  right: calc(var(--ancho) * -0.6);
}
.bm-bus__rueda--di,
.bm-bus__rueda--dd {
  top: calc(var(--bm-cell) * 1.5);
}
.bm-bus__rueda--ti,
.bm-bus__rueda--td {
  bottom: calc(var(--bm-cell) * 1.1);
}
.bm--horizontal .bm-bus__rueda {
  width: var(--largo);
  height: var(--ancho);
}
.bm--horizontal .bm-bus__rueda--di,
.bm--horizontal .bm-bus__rueda--ti {
  left: auto;
  top: calc(var(--ancho) * -0.6);
  bottom: auto;
}
.bm--horizontal .bm-bus__rueda--dd,
.bm--horizontal .bm-bus__rueda--td {
  right: auto;
  bottom: calc(var(--ancho) * -0.6);
  top: auto;
}
.bm--horizontal .bm-bus__rueda--di,
.bm--horizontal .bm-bus__rueda--dd {
  left: calc(var(--bm-cell) * 1.5);
}
.bm--horizontal .bm-bus__rueda--ti,
.bm--horizontal .bm-bus__rueda--td {
  right: calc(var(--bm-cell) * 1.1);
}
/* Luces: faros claros al frente y pilotos rojos atrás, apenas encendidos. */
.bm-bus__luz {
  position: absolute;
  width: calc(var(--bm-cell) * 0.5);
  height: calc(var(--bm-cell) * 0.1);
  border-radius: 999px;
}
.bm-bus__luz--faro-i,
.bm-bus__luz--faro-d {
  top: calc(var(--bm-cell) * 0.1);
  background: #e8f6ff;
  box-shadow: 0 0 calc(var(--bm-cell) * 0.25) rgb(125 211 252 / 0.7);
}
.bm-bus__luz--piloto-i,
.bm-bus__luz--piloto-d {
  bottom: calc(var(--bm-cell) * 0.08);
  background: color-mix(in srgb, var(--p-red-500, #ef4444) 55%, var(--p-content-background));
  box-shadow: 0 0 calc(var(--bm-cell) * 0.2) color-mix(in srgb, var(--p-red-500, #ef4444) 35%, transparent);
}
.bm-bus__luz--faro-i,
.bm-bus__luz--piloto-i {
  left: calc(var(--bm-cell) * 0.55);
}
.bm-bus__luz--faro-d,
.bm-bus__luz--piloto-d {
  right: calc(var(--bm-cell) * 0.55);
}
.bm--horizontal .bm-bus__luz {
  width: calc(var(--bm-cell) * 0.1);
  height: calc(var(--bm-cell) * 0.5);
}
.bm--horizontal .bm-bus__luz--faro-i,
.bm--horizontal .bm-bus__luz--faro-d {
  top: auto;
  left: calc(var(--bm-cell) * 0.1);
}
.bm--horizontal .bm-bus__luz--piloto-i,
.bm--horizontal .bm-bus__luz--piloto-d {
  bottom: auto;
  left: auto;
  right: calc(var(--bm-cell) * 0.08);
}
.bm--horizontal .bm-bus__luz--faro-i,
.bm--horizontal .bm-bus__luz--piloto-i {
  bottom: calc(var(--bm-cell) * 0.55);
}
.bm--horizontal .bm-bus__luz--faro-d,
.bm--horizontal .bm-bus__luz--piloto-d {
  top: calc(var(--bm-cell) * 0.55);
}
</style>
