<!--
  Rango de horas de la grilla: una línea de tiempo de izquierda a derecha con
  una muesca por cada hora de salida de los días a la vista (`store.muescas`),
  repartidas en secuencia (a igual distancia, no a escala de reloj); la
  primera de cada hora, más alta y con su número; en los extremos, la primera
  y la última hora completas. Dos palancas (GSAP Draggable) recorren la
  línea: cada una va desde su extremo hasta chocar con la otra (pueden quedar
  en la misma muesca, nunca cruzarse ni montarse: la de la izquierda se
  extiende a la izquierda y la otra a la derecha) y, al soltarla, converge a
  la muesca más cercana. La grilla se filtra por las horas entre las dos,
  ambas incluidas (`store.rango`); con las dos en los extremos no filtra.
  Con el teclado, cada palanca es un deslizador (flechas, Re Pág/Av Pág,
  Inicio y Fin).
-->
<template>
  <div v-if="store.muescas.length > 1" class="rango" role="group" aria-label="Rango de horas">
    <div class="rango__marco">
      <div ref="pista" class="rango__pista">
        <div class="rango__linea" aria-hidden="true" />
        <div class="rango__tramo" :style="{ left: `${pos[0]}px`, width: `${Math.max(0, pos[1] - pos[0])}px` }" aria-hidden="true" />
        <span
          v-for="(h, i) in store.muescas"
          :key="h"
          class="rango__muesca"
          :class="{ 'rango__muesca--hora': i === 0 || cambiaHora(i), 'rango__muesca--fuera': i < vivo[0] || i > vivo[1], 'rango__muesca--cerca': i === vivo[0] || i === vivo[1] }"
          :style="{ left: `${x(i)}px` }"
          aria-hidden="true"
        />
        <span v-for="e in etiquetas" :key="e.i" class="rango__etiqueta" :class="e.clase" :style="{ left: `${x(e.i)}px` }" aria-hidden="true">{{ e.texto }}</span>
        <div
          v-for="lado in LADOS"
          :key="lado"
          :ref="(el) => (asas[lado] = el as HTMLElement | null)"
          class="rango__asa"
          :class="[lado === 0 ? 'rango__asa--desde' : 'rango__asa--hasta', { 'rango__asa--activa': activa === lado }]"
          role="slider"
          tabindex="0"
          :aria-label="lado === 0 ? 'Desde' : 'Hasta'"
          :aria-valuemin="0"
          :aria-valuemax="ultima"
          :aria-valuenow="vivo[lado]"
          :aria-valuetext="store.muescas[vivo[lado]]"
          @keydown="teclear($event, lado)"
        >
          <span class="rango__valor tabular-nums">{{ store.muescas[vivo[lado]] }}</span>
        </div>
      </div>
    </div>
    <Button severity="secondary" text rounded size="small" class="tap-target" :class="{ invisible: !store.rango }" aria-label="Todo el día" v-tooltip.bottom="'Todo el día'" @click="todoElDia">
      <template #icon><icon name="close" /></template>
    </Button>
  </div>
</template>

<script setup lang="ts">
import { gsap } from "gsap";
import { Draggable } from "gsap/Draggable";
import { indicesDeRango, muescaCercana, rangoEntre } from "@/core/salida/calendario";
import { useCalendarioSalidasStore } from "./store";

gsap.registerPlugin(Draggable);

type Lado = 0 | 1;
const LADOS: Lado[] = [0, 1];
/** Lo que tarda una palanca en converger a su muesca al soltarla (s). */
const AJUSTE = 0.32;

const store = useCalendarioSalidasStore();
const pista = ref<HTMLElement | null>(null);
const asas: [HTMLElement | null, HTMLElement | null] = [null, null];

const ancho = ref(0);
const rem = ref(16);
const ultima = computed(() => store.muescas.length - 1);
const paso = computed(() => (ultima.value > 0 ? ancho.value / ultima.value : 0));
const x = (i: number) => i * paso.value;
const cambiaHora = (i: number) => i > 0 && store.muescas[i]!.slice(0, 2) !== store.muescas[i - 1]!.slice(0, 2);

/** Las muescas de las palancas ya asentadas (las del filtro). */
const indices = ref<[number, number]>([0, 0]);
/** La muesca más cercana a cada palanca, también mientras se mueve: su hora y lo resaltado. */
const vivo = ref<[number, number]>([0, 0]);
/** Dónde está cada palanca (px), también mientras se arrastra o converge: el tramo elegido de la línea. */
const pos = ref<[number, number]>([0, 0]);
/** La palanca que se arrastra o converge; mientras tanto, nada la recoloca desde afuera. */
const activa = ref<Lado | null>(null);

/** Hasta dónde llega cada palanca (muescas): desde su extremo hasta la otra. */
const limites = (lado: Lado): [number, number] => (lado === 0 ? [0, indices.value[1]] : [indices.value[0], ultima.value]);

const conLado = <T,>(par: [T, T], lado: Lado, valor: T): [T, T] => (lado === 0 ? [valor, par[1]] : [par[0], valor]);

/** Las palancas donde dice el rango (sin él, en los extremos): al cambiar las muescas, el rango o el ancho. */
function colocar() {
  if (activa.value !== null) return;
  const ij = indicesDeRango(store.muescas, store.rango) ?? [0, ultima.value];
  indices.value = [ij[0], ij[1]];
  vivo.value = [ij[0], ij[1]];
  pos.value = [x(ij[0]), x(ij[1])];
  LADOS.forEach((lado) => asas[lado] && gsap.set(asas[lado], { x: pos.value[lado] }));
  draggables.forEach((d) => d.update());
}

/** Mientras se mueve: dónde está y cuál es su muesca más cercana (sin pasar de la otra). */
function seguir(lado: Lado, px: number) {
  pos.value = conLado(pos.value, lado, px);
  const [min, max] = limites(lado);
  vivo.value = conLado(vivo.value, lado, muescaCercana(px, paso.value, min, max));
}

/** Lleva la palanca a la muesca `i`, convergiendo, y filtra por el rango que queda. */
function asentar(lado: Lado, i: number) {
  const el = asas[lado];
  if (!el) return;
  const muescas = store.muescas;
  activa.value = lado;
  indices.value = conLado(indices.value, lado, i);
  gsap.to(el, {
    x: x(i),
    duration: AJUSTE,
    ease: "power3.out",
    overwrite: true,
    onUpdate: () => seguir(lado, Number(gsap.getProperty(el, "x"))),
    onComplete: () => {
      activa.value = null;
      vivo.value = conLado(vivo.value, lado, i);
      draggables[lado]?.update();
      const r = rangoEntre(muescas, indices.value[0], indices.value[1]);
      // Soltarla donde estaba no vuelve a filtrar (ni mueve la grilla).
      if (r?.desde !== store.rango?.desde || r?.hasta !== store.rango?.hasta) store.rango = r;
    },
  });
}

const TECLAS: Record<string, (actual: number, min: number, max: number) => number> = {
  ArrowLeft: (a) => a - 1,
  ArrowDown: (a) => a - 1,
  ArrowRight: (a) => a + 1,
  ArrowUp: (a) => a + 1,
  PageDown: (a) => a - 5,
  PageUp: (a) => a + 5,
  Home: (_a, min) => min,
  End: (_a, _min, max) => max,
};

function teclear(e: KeyboardEvent, lado: Lado) {
  const mover = TECLAS[e.key];
  if (!mover) return;
  e.preventDefault();
  const [min, max] = limites(lado);
  asentar(lado, Math.min(max, Math.max(min, mover(indices.value[lado], min, max))));
}

function todoElDia() {
  store.rango = null;
}

/**
 * Etiquetas bajo la línea: los extremos con la hora completa y, entre ellos,
 * el número de cada hora que empieza donde quepa sin montarse con la anterior.
 */
const etiquetas = computed(() => {
  const m = store.muescas;
  const n = m.length;
  if (n < 2 || !ancho.value) return [];
  const extremo = 2.4 * rem.value;
  const medio = 0.6 * rem.value;
  const hueco = 0.45 * rem.value;
  const lista: Array<{ i: number; texto: string; clase: string }> = [{ i: 0, texto: m[0]!, clase: "rango__etiqueta--inicio" }];
  let fin = extremo;
  for (let i = 1; i < n - 1; i++) {
    const xi = x(i);
    if (!cambiaHora(i) || xi - medio < fin + hueco || xi + medio + hueco > ancho.value - extremo) continue;
    lista.push({ i, texto: m[i]!.slice(0, 2), clase: "" });
    fin = xi + medio;
  }
  lista.push({ i: n - 1, texto: m[n - 1]!, clase: "rango__etiqueta--fin" });
  return lista;
});

let draggables: Draggable[] = [];
function crear() {
  draggables.forEach((d) => d.kill());
  draggables = LADOS.flatMap((lado) => {
    const el = asas[lado];
    if (!el) return [];
    return Draggable.create(el, {
      type: "x",
      cursor: "grab",
      activeCursor: "grabbing",
      zIndexBoost: true,
      onPress(this: Draggable) {
        gsap.killTweensOf(el);
        activa.value = lado;
        const [min, max] = limites(lado);
        this.applyBounds({ minX: x(min), maxX: x(max) });
      },
      onDrag(this: Draggable) {
        seguir(lado, this.x);
      },
      onRelease(this: Draggable) {
        const [min, max] = limites(lado);
        asentar(lado, muescaCercana(this.x, paso.value, min, max));
      },
    });
  });
}

const observador = new ResizeObserver(() => {
  ancho.value = pista.value?.clientWidth ?? 0;
});

// La pista aparece y desaparece con las muescas (hace falta más de una): ahí se miden y se arman las palancas.
watch(
  pista,
  (el, antes) => {
    if (antes) observador.unobserve(antes);
    if (!el) {
      draggables.forEach((d) => d.kill());
      draggables = [];
      return;
    }
    rem.value = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    ancho.value = el.clientWidth;
    observador.observe(el);
    crear();
    colocar();
  },
  { flush: "post" },
);
watch([() => store.muescas, () => store.rango, ancho], () => colocar(), { flush: "post" });

onBeforeUnmount(() => {
  observador.disconnect();
  draggables.forEach((d) => d.kill());
});
</script>

<style scoped>
/*
 * La línea, sus muescas y etiquetas debajo, y las palancas encima: una
 * etiqueta con su hora y un vástago hasta la línea. La de «desde» crece a la
 * izquierda de su muesca y la de «hasta» a la derecha: juntas no se montan.
 * El marco deja a los lados el ancho de una etiqueta para los extremos.
 */
.rango {
  --tag: 3.9rem;
  --alto-tag: 2rem;
  --linea-y: 2.6rem;
  --knob: 0.95rem;
  display: flex;
  align-items: flex-start;
  gap: 0.25rem;
  /* Es un control: arrastrar no selecciona las horas. */
  user-select: none;
}
.rango__marco {
  flex: 1;
  min-width: 0;
  padding-inline: var(--tag);
}
.rango__pista {
  position: relative;
  height: calc(var(--linea-y) + 1.75rem);
}
.rango__linea,
.rango__tramo {
  position: absolute;
  top: var(--linea-y);
  border-radius: 999px;
  pointer-events: none;
}
.rango__linea {
  right: 0;
  left: 0;
  height: 2px;
  background: var(--p-surface-300);
}
.rango__tramo {
  height: 4px;
  margin-top: -1px;
  background: var(--p-primary-color);
}
.rango__muesca {
  position: absolute;
  top: calc(var(--linea-y) + 0.35rem);
  width: 1px;
  height: 0.3rem;
  background: var(--p-surface-500);
  transform: translateX(-50%);
  transition:
    background-color 0.15s,
    height 0.15s;
  pointer-events: none;
}
.rango__muesca--hora {
  height: 0.55rem;
  background: var(--p-surface-600);
}
.rango__muesca--fuera {
  background: var(--p-surface-300);
}
.rango__muesca--cerca {
  width: 2px;
  height: 0.65rem;
  background: var(--p-primary-color);
}
.rango__etiqueta {
  position: absolute;
  top: calc(var(--linea-y) + 0.95rem);
  color: var(--p-text-muted-color);
  font-size: 0.7rem;
  font-variant-numeric: tabular-nums;
  line-height: 1;
  white-space: nowrap;
  transform: translateX(-50%);
  pointer-events: none;
}
.rango__etiqueta--inicio,
.rango__etiqueta--fin {
  color: var(--p-text-color);
  font-weight: 600;
}
.rango__etiqueta--inicio {
  transform: none;
}
.rango__etiqueta--fin {
  transform: translateX(-100%);
}

/* La palanca: su caja va de la etiqueta a la línea; el borde del lado de la otra está en su muesca. */
.rango__asa {
  position: absolute;
  top: 0;
  left: 0;
  width: var(--tag);
  height: calc(var(--linea-y) + 0.5rem);
  outline: none;
  touch-action: none;
  user-select: none;
}
.rango__asa--desde {
  margin-left: calc(-1 * var(--tag));
}
.rango__valor {
  display: flex;
  height: var(--alto-tag);
  align-items: center;
  justify-content: center;
  border-radius: var(--p-border-radius-md, 0.4rem);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font-size: 0.9rem;
  font-weight: 650;
  box-shadow: 0 1px 2px color-mix(in srgb, var(--p-primary-color) 35%, transparent);
  transition:
    box-shadow 0.15s,
    transform 0.15s;
}
.rango__asa--desde .rango__valor {
  border-bottom-right-radius: 0;
}
.rango__asa--hasta .rango__valor {
  border-bottom-left-radius: 0;
}
/* El vástago hasta la línea y la perilla sobre ella. */
.rango__asa::before,
.rango__asa::after {
  position: absolute;
  background: var(--p-primary-color);
  content: "";
}
.rango__asa::before {
  top: var(--alto-tag);
  width: 2px;
  height: calc(var(--linea-y) - var(--alto-tag) + 0.1rem);
}
.rango__asa::after {
  top: calc(var(--linea-y) - var(--knob) / 2);
  width: var(--knob);
  height: var(--knob);
  border: 2px solid var(--p-content-background);
  border-radius: 999px;
}
.rango__asa--desde::before {
  right: -1px;
}
.rango__asa--desde::after {
  right: calc(var(--knob) / -2);
}
.rango__asa--hasta::before {
  left: -1px;
}
.rango__asa--hasta::after {
  left: calc(var(--knob) / -2);
}
.rango__asa--activa .rango__valor,
.rango__asa:hover .rango__valor {
  box-shadow: 0 4px 12px -2px color-mix(in srgb, var(--p-primary-color) 55%, transparent);
  transform: translateY(-1px);
}
.rango__asa:focus-visible .rango__valor {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
@media (prefers-reduced-motion: reduce) {
  .rango__valor,
  .rango__muesca {
    transition: none;
  }
}
</style>
