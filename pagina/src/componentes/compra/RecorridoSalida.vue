<!--
  El recorrido de una salida en la lista (ADR-030): una línea con un bus en cada
  punta y un punto por parada (las de en medio, solo si su nombre cabe); arriba de cada parada su hora («≈» si es estimada) y
  abajo su nombre, donde quepan (`disponer`: mandan donde sube y baja el cliente y
  las puntas del bus; las de en medio, más chicas y tenues, mientras haya lugar).
  Si el viaje del cliente es un tramo, lo que queda fuera se ve más tenue, salvo
  las puntas del bus. Sobre cada parada de en medio con su nombre a la vista, un
  bus tenue entre la hora y la línea y, si su enclave tiene ícono, el ícono debajo,
  entre el punto y el nombre. Las paradas de en medio dicen su nombre y hora en un globo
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
          <!--
            Autocar moderno de perfil, mirando a la derecha: largo y bajo, con la franja de
            vidrio continua y el parabrisas inclinado; el de doble planta, con la planta alta
            panorámica y tres ejes.
          -->
          <template v-if="doblePlanta">
            <path
              d="M2.2 3h17.5c.55 0 1.05.3 1.32.77l1.78 3.1c.13.23.2.48.2.75v6.98c0 .55-.45 1-1 1H2.2A1.2 1.2 0 0 1 1 14.6V4.2A1.2 1.2 0 0 1 2.2 3Z"
              fill="currentColor"
            />
            <path
              d="M2.3 4.1h17.3c.3 0 .58.16.73.42l1.66 2.78H2.3zM2.3 8.6h3.4v2.6H2.3zM6.5 8.6h3.4v2.6H6.5zM10.7 8.6h3.4v2.6h-3.4zM17.4 8.6h5.2v2.6h-5.2z"
              fill="#fff"
            />
            <path
              d="M5.6 4.1h.45v3.2H5.6zM9 4.1h.45v3.2H9zM12.4 4.1h.45v3.2h-.45zM15.8 4.1h.45v3.2h-.45z"
              fill="currentColor"
            />
          </template>
          <template v-else>
            <path
              d="M2.2 7h17.1c.5 0 .97.25 1.25.66l2.25 3.4c.13.2.2.43.2.67v3.07c0 .55-.45 1-1 1H2.2A1.2 1.2 0 0 1 1 14.6V8.2A1.2 1.2 0 0 1 2.2 7Z"
              fill="currentColor"
            />
            <path
              d="M2.3 8.1h16.9c.27 0 .52.14.66.37l1.66 2.63H2.3z"
              fill="#fff"
            />
            <path
              d="M5.6 8.1h.45v3H5.6zM9 8.1h.45v3H9zM12.4 8.1h.45v3h-.45zM15.8 8.1h.45v3h-.45z"
              fill="currentColor"
            />
          </template>
          <path d="M1 12.7h22" stroke="#fff" stroke-width=".5" opacity=".6" />
          <path d="M21.3 13.4h1.2v.7h-1.2z" fill="#fff" opacity=".85" />
          <circle
            v-for="cx in doblePlanta ? [5.2, 9.3, 18.6] : [5.3, 18.6]"
            :key="cx"
            :cx="cx"
            cy="15.2"
            r="1.85"
            fill="currentColor"
            stroke="#fff"
            stroke-width="1.1"
          />
        </svg>
        <span v-if="i !== 0 && i !== ultima && nombrada(i)" class="punto" />
        <IconoDinamico
          v-if="i !== 0 && i !== ultima && nombrada(i) && p.icono"
          class="icono"
          :nombre="p.icono"
        />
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
        <span class="nombre" :style="recorte(i)">{{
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
import IconoDinamico from "@/componentes/IconoDinamico.vue";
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
/** El bus es de doble planta: se dibuja con dos filas de ventanas. */
const doblePlanta = computed(() => (props.s.plantas ?? 1) > 1);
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
/* Cuatro filas: las horas, el camino (los buses ruedan sobre él), los íconos de las paradas de en medio y los nombres. */
.lienzo {
  --fila-hora: 1.375rem;
  --fila-camino: 1.5rem;
  --fila-icono: 1.25rem;
  --fila-nombre: 1.25rem;
  --camino: calc(var(--fila-hora) + 1.125rem);
  position: relative;
  display: block;
  height: calc(
    var(--fila-hora) + var(--fila-camino) + var(--fila-icono) +
      var(--fila-nombre)
  );
  /* Hasta medir los rótulos no se muestra nada (no salta). */
  visibility: hidden;
}
.recorrido--listo .lienzo {
  visibility: visible;
}

.linea {
  position: absolute;
  top: var(--camino);
  /*height: 2px;*/
  border-top: 4px double var(--color-marca-700);
  /*margin-top: -1.5px;*/
  border-radius: 999px;
  /*background: var(--color-marca-700);*/
  opacity: 0.2;
  margin-top: -2px;
}
.linea--fuera {
  height: 1px;
  margin-top: -1px;
  background: var(--p-slate-300);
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
.punto {
  display: block;
  width: 0.5rem;
  height: 0.5rem;
  border: 2px solid var(--color-marca-700);
  border-radius: 999px;
  background: #fff;
  /*opacity: 0.5;*/
}
.parada--fuera .punto {
  width: 0.4375rem;
  height: 0.4375rem;
  border-color: var(--p-slate-300);
}
/* Donde sube y baja el cliente (en medio del recorrido del bus). */
.parada--cliente .punto {
  width: 0.875rem;
  height: 0.875rem;
  border-width: 3px;
  opacity: 1;
}
/* El ícono del enclave de una parada de en medio con nombre: bajo el punto, entre él y el nombre (como el bus tenue arriba). */
.icono {
  position: absolute;
  left: 50%;
  top: calc(50% + 0.45rem);
  width: 1rem;
  height: 1rem;
  color: var(--color-marca-700);
  /*opacity: 0.5;*/
  transform: translateX(-50%);
}
.parada--fuera .icono {
  color: var(--p-slate-500);
}
.parada--cliente .icono {
  top: calc(50% + 0.6rem);
  width: 1.25rem;
  height: 1.25rem;
  opacity: 1;
}
.parada--cliente .bus {
  /*opacity: 0.8;*/
}
/* El bus mira a la derecha y rueda sobre la línea. */
.bus {
  display: block;
  width: 1.5rem;
  height: 1.125rem;
  color: var(--color-marca-700);
  transform: translateY(-0.4rem);
  /*opacity: 0.7;*/
}
.parada--punta .bus {
  color: var(--p-slate-500);
  opacity: 1;
}
/* Encima de una parada con nombre, entre la hora y la línea. */
.bus--tenue {
  position: absolute;
  left: 50%;
  bottom: calc(50% + 0.3rem);
  width: 1.25rem;
  height: 1rem;
  opacity: 0.6;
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
  grid-template-rows:
    var(--fila-hora) var(--fila-camino) var(--fila-icono)
    var(--fila-nombre);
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
  grid-row: 4;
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
  /*opacity: 0.6;*/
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
