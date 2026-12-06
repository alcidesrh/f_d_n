<!--
  El recorrido de una salida en la lista (ADR-030): una carretera con un bus en cada
  punta y una estación de bus por cada parada de en medio (solo si su nombre cabe); arriba de cada una su hora («≈» si es estimada) y
  abajo su nombre, donde quepan (`disponer`: mandan donde sube y baja el cliente y
  las puntas del bus; las de en medio, más chicas y tenues, mientras haya lugar).
  Si el viaje del cliente es un tramo, lo que queda fuera se ve más tenue, salvo
  las puntas del bus. Sobre cada parada de en medio con su nombre a la vista, un
  bus tenue entre la hora y la estación. Las paradas de en medio dicen su nombre y hora en un globo
  (`title`). El dibujo es solo para la vista; para los lectores de pantalla, un
  resumen (describe el botón de la tarjeta).
-->
<template>
  <span
    ref="caja"
    class="recorrido"
    :class="{ 'recorrido--tramo': tramo, 'recorrido--listo': !!disp }"
  >
    <span class="sr-only">{{ resumen }}</span>
    <span v-if="paradas.length >= 2" class="lienzo" aria-hidden="true">
      <span
        v-for="(l, k) in lineas"
        :key="`l${k}`"
        class="linea"
        :class="`linea--${l.tipo}`"
        :style="{ left: `${l.desde}px`, width: `${l.hasta - l.desde}px` }"
      />
      <span
        v-for="(p, i) in paradas"
        :key="`p${p.id}-${i}`"
        class="parada"
        :class="`parada--${papeles[i]}`"
        :style="{ left: `${disp?.x[i] ?? 0}px` }"
        :title="globo(i)"
      >
        <svg
          v-if="i === 0 || i === ultima || nombrada(i)"
          class="bus"
          :class="{ 'bus--tenue': i !== 0 && i !== ultima }"
          viewBox="0 0 24 18"
        >
          <path
            d="M2.6 2h14.9c.95 0 1.8.55 2.2 1.4l2.5 5.3c.17.37.26.77.26 1.18V13c0 .83-.67 1.5-1.5 1.5H2.6c-.88 0-1.6-.72-1.6-1.6V3.6C1 2.72 1.72 2 2.6 2Z"
            fill="currentColor"
          />
          <path
            d="M3.2 4.2h2.9v3.3H3.2zM7.4 4.2h2.9v3.3H7.4zM11.6 4.2h2.9v3.3h-2.9zM16 4.2h1.4c.32 0 .6.18.73.47l1.33 2.83H16z"
            fill="#fff"
          />
          <circle
            cx="6"
            cy="14.6"
            r="2.25"
            fill="currentColor"
            stroke="#fff"
            stroke-width="1.3"
          />
          <circle
            cx="17.4"
            cy="14.6"
            r="2.25"
            fill="currentColor"
            stroke="#fff"
            stroke-width="1.3"
          />
        </svg>
        <svg
          v-if="i !== 0 && i !== ultima && nombrada(i)"
          class="estacion"
          viewBox="0 0 16 16"
          aria-hidden="true"
        >
          <rect x="7.25" y="8" width="1.5" height="6.5" rx="0.5" fill="currentColor" />
          <rect x="5" y="14.5" width="6" height="1.5" rx="0.75" fill="currentColor" />
          <rect x="2" y="1" width="12" height="8" rx="2" fill="currentColor" />
          <rect x="4" y="2.75" width="8" height="4.25" rx="1" fill="#fff" />
          <rect x="4.75" y="3.5" width="2" height="1.5" fill="currentColor" />
          <rect x="7" y="3.5" width="2" height="1.5" fill="currentColor" />
          <rect x="9.25" y="3.5" width="2" height="1.5" fill="currentColor" />
        </svg>
      </span>
      <span
        v-for="(p, i) in paradas"
        :key="`r${p.id}-${i}`"
        class="rotulo"
        :class="claseRotulo(i)"
        :style="{ left: `${disp?.rotulos[i]?.izquierda ?? 0}px` }"
        :title="globo(i) ?? p.nombre ?? undefined"
      >
        <span v-if="horas[i]" class="hora">
          <!-- <template v-if="horas[i]!.aprox">≈</template> -->
          {{ horas[i]!.hora
          }}<small v-if="horas[i]!.periodo">{{
            horas[i]!.periodo
          }}</small></span
        >
        <span class="nombre text-md! mt-1" :style="recorte(i)">{{
          nombreCorto(p.nombre)
        }}</span>
      </span>
    </span>
  </span>
</template>

<script setup lang="ts">
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
  watch,
} from "vue";
import { useI18n } from "vue-i18n";
import { REGION, type Idioma } from "@/i18n";
import { hora } from "@/modelo";
import {
  disponer,
  horaDeParada,
  nombreCorto,
  papel,
  type Disposicion,
} from "@/recorrido";
import type { Salida } from "@/tipos";

const props = defineProps<{ s: Salida }>();
const { t, locale } = useI18n();
const region = computed(() => REGION[locale.value as Idioma]);

const paradas = computed(() => props.s.recorrido ?? []);
const ultima = computed(() => paradas.value.length - 1);
const sube = computed(() => props.s.sube ?? 0);
const baja = computed(() => props.s.baja ?? ultima.value);
/** El cliente no hace todo el recorrido del bus. */
const tramo = computed(() => sube.value > 0 || baja.value < ultima.value);
const papeles = computed(() =>
  paradas.value.map((_, i) => papel(i, sube.value, baja.value, ultima.value)),
);
const horas = computed(() => {
  const base = paradas.value[sube.value]?.hora ?? null;
  return paradas.value.map((p) => horaDeParada(p, base, region.value));
});

const caja = ref<HTMLElement | null>(null);
const disp = shallowRef<Disposicion | null>(null);

/** La línea del viaje del cliente y, si hace un tramo, lo de antes y lo de después (tenue). */
const lineas = computed(() => {
  const x = disp.value?.x;
  if (!x) return [];
  const tramos = [
    { desde: x[sube.value]!, hasta: x[baja.value]!, tipo: "viaje" },
  ];
  if (sube.value > 0)
    tramos.unshift({ desde: x[0]!, hasta: x[sube.value]!, tipo: "fuera" });
  if (baja.value < ultima.value)
    tramos.push({
      desde: x[baja.value]!,
      hasta: x[ultima.value]!,
      tipo: "fuera",
    });
  return tramos;
});

function claseRotulo(i: number) {
  const r = disp.value?.rotulos[i];
  return [
    `rotulo--${papeles.value[i]}`,
    `ancla-${r?.ancla ?? "centro"}`,
    { "rotulo--oculto": !r?.visible, "rotulo--compacto": r?.compacto },
  ];
}
/** Parada de en medio con su nombre a la vista (lleva el bus tenue encima). */
function nombrada(i: number): boolean {
  const r = disp.value?.rotulos[i];
  return !!r?.visible && !r.compacto;
}
/** El nombre de una punta del bus que no cabe entero, cortado con «…». */
function recorte(i: number) {
  const ancho = disp.value?.rotulos[i]?.recorte;
  return ancho
    ? { maxWidth: `${ancho}px`, overflow: "hidden", textOverflow: "ellipsis" }
    : undefined;
}

/** Para los lectores de pantalla: de dónde a dónde, a qué hora, cuántas paradas y, en un tramo, el bus. */
/** El globo de una parada de en medio: su nombre y la hora, si se sabe. */
function globo(i: number): string | undefined {
  if (i === 0 || i === ultima.value) return undefined;
  const h = horas.value[i];
  const nombre = paradas.value[i]!.nombre ?? "";
  return h
    ? `${nombre} · ${h.aprox ? "≈ " : ""}${h.hora}${h.periodo ? ` ${h.periodo}` : ""}`
    : nombre;
}

const resumen = computed(() => {
  const p = paradas.value;
  if (p.length < 2) return "";
  const horaEn = (i: number) => {
    const iso = p[i]?.hora;
    if (!iso) return t("salidas.sinHoraParada");
    return p[i]!.aprox
      ? t("salidas.horaAprox", { hora: hora(iso, region.value) })
      : hora(iso, region.value);
  };
  const intermedias = Math.max(0, baja.value - sube.value - 1);
  const partes = [
    t("salidas.resumen", {
      sube: p[sube.value]!.nombre ?? "",
      hora: horaEn(sube.value),
      baja: p[baja.value]!.nombre ?? "",
      llegada: horaEn(baja.value),
    }),
    t("salidas.paradas", { n: intermedias }, intermedias),
  ];
  if (tramo.value)
    partes.push(
      t("salidas.busDe", {
        origen: p[0]!.nombre ?? "",
        destino: p[ultima.value]!.nombre ?? "",
      }),
    );
  return `${partes.join(". ")}.`;
});

/**
 * Mide los rótulos (su ancho no depende del de la tarjeta, sí del tamaño de letra) y los
 * acomoda. `scrollWidth`: el ancho entero aunque el nombre esté cortado.
 */
function acomodar() {
  const el = caja.value;
  if (!el || paradas.value.length < 2) return;
  const rotulos = [...el.querySelectorAll<HTMLElement>(".rotulo")];
  const ancho = (r: HTMLElement, clase: string) =>
    r.querySelector<HTMLElement>(clase)?.scrollWidth ?? 0;
  const nombres = rotulos.map((r) => ancho(r, ".nombre"));
  const bus =
    el.querySelector(".bus:not(.bus--tenue)")?.getBoundingClientRect().width ||
    24;
  disp.value = disponer({
    ancho: el.clientWidth,
    bus,
    rotulos: rotulos.map((r, i) => Math.max(nombres[i]!, ancho(r, ".hora"))),
    nombres,
    sube: sube.value,
    baja: baja.value,
  });
}

let observador: ResizeObserver | undefined;
onMounted(() => {
  acomodar();
  if (caja.value) {
    observador = new ResizeObserver(() => acomodar());
    observador.observe(caja.value);
  }
  // Con la letra de la página ya cargada los anchos cambian.
  void document.fonts?.ready.then(() => acomodar());
});
watch([paradas, locale], () => void nextTick(acomodar));
onBeforeUnmount(() => observador?.disconnect());
</script>

<style scoped>
.recorrido {
  display: block;
  min-width: 0;
}
/* Tres filas: las horas, la carretera (los buses van encima, sin tocarla) y los nombres. */
.lienzo {
  --fila-hora: 1.375rem;
  --fila-camino: 3rem;
  --fila-nombre: 1.25rem;
  --camino: calc(var(--fila-hora) + 2.375rem);
  position: relative;
  display: block;
  height: calc(var(--fila-hora) + var(--fila-camino) + var(--fila-nombre));
  /* Hasta medir los rótulos no se muestra nada (no salta). */
  visibility: hidden;
}
.recorrido--listo .lienzo {
  visibility: visible;
}

/* La carretera del viaje, como la del resumen de la compra: dos orillas y la línea del centro punteada. */
.linea {
  position: absolute;
  top: var(--camino);
  box-sizing: border-box;
  height: 0.75rem;
  margin-top: -0.375rem;
  border-block: 2px solid var(--p-surface-300);
  background: repeating-linear-gradient(
      90deg,
      var(--p-surface-300) 0 0.5rem,
      transparent 0.5rem 1rem
    )
    center / 100% 2px no-repeat;
}
/* Lo que queda fuera del viaje del cliente: la misma carretera, tenue. */
.linea--fuera {
  opacity: 0.5;
}

.parada {
  position: absolute;
  top: var(--camino);
  display: block;
  line-height: 0;
  transform: translate(-50%, -50%);
}
/* Las de en medio, con un poco de aire alrededor para apuntarles (el globo). */
.parada--dentro,
.parada--fuera,
.parada--cliente {
  padding: 0.375rem;
  cursor: help;
}
/* La estación de una parada de en medio con nombre: un letrero de bus sobre la carretera. */
.estacion {
  display: block;
  width: 0.875rem;
  height: 0.875rem;
  color: var(--color-marca-700);
  opacity: 0.5;
}
.parada--fuera .estacion {
  color: var(--p-slate-400);
  opacity: 0.6;
}
/* Donde sube y baja el cliente (en medio del recorrido del bus). */
.parada--cliente .estacion {
  width: 1rem;
  height: 1rem;
  opacity: 1;
}
.parada--cliente .bus {
  opacity: 0.8;
}
/* El bus mira a la derecha y va encima de la carretera, sin tocarla. */
.bus {
  display: block;
  width: 1.5rem;
  height: 1.125rem;
  color: var(--color-marca-700);
  transform: translateY(calc(-100% - 0.25rem));
  opacity: 0.3;
}
.parada--punta .bus {
  color: var(--p-slate-500);
  opacity: 1;
}
/* Encima de la estación de una parada con nombre, entre la hora y la estación. */
.bus--tenue {
  position: absolute;
  left: 50%;
  bottom: calc(100% - 0.1875rem);
  width: 0.95rem;
  height: 0.7rem;
  /*opacity: 0.7;*/
  transform: translateX(-50%);
}
.parada--fuera .bus--tenue {
  color: var(--p-slate-500);
  opacity: 1;
}

.rotulo {
  position: absolute;
  top: 0;
  display: grid;
  grid-template-rows: var(--fila-hora) var(--fila-camino) var(--fila-nombre);
  justify-items: center;
  width: max-content;
  line-height: 1.2;
  white-space: nowrap;
}
.ancla-inicio {
  justify-items: start;
}
.ancla-fin {
  justify-items: end;
}
.rotulo--oculto {
  visibility: hidden;
}
/* Sin lugar para la hora: queda fuera del flujo (y medible) y no se ve. */
.rotulo--compacto .hora {
  position: absolute;
  visibility: hidden;
}
.hora {
  grid-row: 1;
  align-self: end;
  font-size: 0.75rem;
  font-variant-numeric: tabular-nums;
  color: var(--p-slate-600);
}
.hora small {
  margin-left: 0.15em;
  font-size: max(0.75rem, 0.72em);
  font-weight: 500;
}
.hora sup {
  margin-left: 0.1em;
  font-size: 0.75rem;
  font-weight: 700;
  color: var(--color-acento-700);
}
.nombre {
  grid-row: 3;
  align-self: start;
  font-size: 0.75rem;
  color: var(--p-slate-600);
}

/* Donde sube y baja el cliente: lo que manda. */
.rotulo--cliente .hora {
  font-size: 1rem;
  font-weight: 600;
  color: var(--p-slate-700);
}
.rotulo--cliente .nombre {
  font-size: 1rem;
  font-weight: 600;
  color: var(--p-slate-700);
}
.recorrido--tramo .rotulo--cliente .nombre {
  color: var(--color-marca-800);
}
/* Las puntas del bus cuando el cliente hace un tramo: se leen, pero no compiten. */
.rotulo--punta .hora {
  font-size: 0.8125rem;
  font-weight: 600;
  color: var(--p-slate-600);
}
.rotulo--punta .nombre {
  font-weight: 500;
  color: var(--p-slate-600);
}
.rotulo--fuera {
  opacity: 0.6;
}

@container salida (width >= 28rem) {
  .lienzo {
    --fila-hora: 1.5rem;
  }
  .rotulo--cliente .hora {
    font-size: 1.125rem;
  }
  .rotulo--cliente .nombre {
    font-size: 0.875rem;
  }
  .rotulo--punta .hora {
    font-size: 0.875rem;
  }
  .rotulo--punta .nombre {
    font-size: 0.8125rem;
  }
}
</style>
