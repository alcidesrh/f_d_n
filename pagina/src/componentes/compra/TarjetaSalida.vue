<!--
  Una salida de la lista: hora, llegada, empresa, bus, ocupación y precio
  (si se vende la Clase B, el de cada clase con su nombre). Las horas son las del viaje del cliente
  (ADR-030): donde sube ("aprox." si no es el origen del bus) y donde baja
  ("+1 día" si llega otro día); la ruta del bus va aparte, como contexto. Es el encabezado del acordeón: al tocarla se
  abre el croquis debajo (slot por defecto).
-->
<template>
  <article
    class="overflow-hidden rounded-2xl border bg-surface-0 shadow-tarjeta transition-colors"
    :class="
      elegida
        ? 'border-2 border-acento-500 bg-acento-50 shadow-md ring-2 ring-acento-500/40'
        : abierta
          ? 'border-marca-700 ring-1 ring-marca-700'
          : 'border-surface-200'
    "
  >
    <h3 class="m-0">
      <button
        :id="`${idBase}-cab`"
        type="button"
        class="grid w-full cursor-pointer grid-cols-[1fr_auto] gap-x-3 gap-y-2 border-0 bg-transparent p-4 text-left text-color disabled:cursor-not-allowed disabled:opacity-60 md:grid-cols-[minmax(0,1fr)_auto_auto] md:items-center md:gap-x-6"
        :aria-expanded="abierta"
        :aria-controls="`${idBase}-panel`"
        :disabled="agotada"
        @click="emit('alternar')"
      >
        <!-- Horario -->
        <span class="col-start-1 row-start-1 flex min-w-0 flex-col gap-1">
          <span class="flex flex-wrap items-baseline gap-x-2">
            <span class="text-xl font-semibold tabular-nums text-slate-700">{{
              horaSube ? hora(horaSube, region) : "—"
            }}</span>
            <span
              v-if="horaSube && !s.subeEnOrigen"
              class="rounded-md bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700"
              >{{ t("salidas.aprox") }}</span
            >
          </span>
          <span
            v-if="!s.subeEnOrigen && s.rutaOrigen"
            class="text-xs font-medium text-slate-600"
            >{{
              t(s.salida ? "salidas.rutaBus" : "salidas.sinHora", {
                ruta: s.ruta,
                origen: s.rutaOrigen,
                hora: hora(s.salidaInicio, region),
              })
            }}</span
          >
        </span>

        <!-- Precio (móvil: arriba a la derecha); con Clase B, el de cada clase con su nombre. -->
        <span
          class="col-start-2 row-start-1 flex flex-col items-end md:col-start-3"
        >
          <template v-if="conClaseB">
            <span
              v-for="c in precios"
              :key="c.clase"
              class="flex items-baseline gap-2 whitespace-nowrap"
            >
              <span class="text-xs font-medium text-slate-600">{{
                t("salidas.clase", { clase: c.clase })
              }}</span>
              <span
                class="font-semibold tabular-nums text-slate-700"
                :class="precios.length > 1 ? 'text-lg leading-snug' : 'text-xl'"
                >{{ c.precio.texto }}</span
              >
            </span>
          </template>
          <span
            v-else
            class="whitespace-nowrap text-xl font-semibold text-slate-700"
            >{{ s.desde.texto }}</span
          >
          <span class="mt-1 hidden md:inline-flex"
            ><span :class="claseBoton"
              ><icon name="armchair" size="1rem" />{{
                abierta ? t("salidas.ocultar") : t("salidas.elegir")
              }}<icon
                :name="abierta ? 'chevron-up' : 'chevron-down'"
                size="1rem" /></span
          ></span>
        </span>

        <!-- Libres y ocupados (o lo elegido aquí) junto al botón; en escritorio, en la columna del medio. -->
        <span
          class="col-span-2 flex items-center justify-between gap-2 text-sm md:col-span-1 md:col-start-2 md:row-start-1"
        >
          <span
            v-if="elegida"
            class="inline-flex items-center gap-1 font-medium text-acento-700"
          >
            <icon name="armchair" size="1rem" />{{ t("salidas.elegida") }} ·
            {{ elegida }}
          </span>
          <span v-else class="flex flex-col items-start gap-1">
            <span
              class="rounded-lg bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-700"
              >{{ t("salidas.libresN", { n: libres }) }}</span
            >
            <span
              class="rounded-lg bg-amber-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-amber-900"
              >{{ t("salidas.ocupadosN", { n: ocupados }) }}</span
            >
            <span
              v-if="agotada || pocos"
              class="text-xs font-semibold"
              :class="agotada ? 'text-red-700' : 'text-acento-700'"
            >
              {{ agotada ? t("salidas.agotado") : t("salidas.ultimos") }}
            </span>
          </span>
          <span :class="[claseBoton, 'md:hidden']"
            ><icon name="armchair" size="1rem" />{{
              abierta ? t("salidas.ocultar") : t("salidas.elegir")
            }}<icon :name="abierta ? 'chevron-up' : 'chevron-down'" size="1rem"
          /></span>
        </span>
      </button>
    </h3>

    <Transition :css="false" @enter="alEntrar" @leave="alSalir">
      <div v-if="abierta" class="overflow-hidden">
        <div
          :id="`${idBase}-panel`"
          role="region"
          :aria-labelledby="`${idBase}-cab`"
          class="border-t border-t-surface-200 bg-surface-50/60"
        >
          <slot />
        </div>
      </div>
    </Transition>
  </article>
</template>

<script setup lang="ts">
import { gsap } from "gsap";
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { REGION, type Idioma } from "@/i18n";
import { hora, porcentajeOcupado } from "@/modelo";
import type { Salida } from "@/tipos";

const props = defineProps<{
  s: Salida;
  abierta: boolean;
  /** Números de asiento elegidos aquí, p. ej. "3, 4". */ elegida?:
    string | null;
}>();
const emit = defineEmits<{ alternar: [] }>();
const { t, locale } = useI18n();

const region = computed(() => REGION[locale.value as Idioma]);
const idBase = computed(() => `salida-${props.s.id}-${props.s.trayecto}`);
const ocupado = computed(() => porcentajeOcupado(props.s));
const agotada = computed(() => props.s.disponibles <= 0);
const claseBoton =
  "inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-white px-3 py-1.5 text-sm font-medium text-slate-800";

// Acordeón suave: el panel crece desde 0 (altura y opacidad) y se pliega al cerrar.
function alEntrar(el: Element, hecho: () => void) {
  gsap.fromTo(
    el,
    { height: 0, opacity: 0 },
    {
      height: "auto",
      opacity: 1,
      duration: 0.5,
      ease: "power2.out",
      onComplete: () => {
        gsap.set(el, { clearProps: "height,opacity" });
        hecho();
      },
    },
  );
}
function alSalir(el: Element, hecho: () => void) {
  gsap.to(el, {
    height: 0,
    opacity: 0,
    duration: 0.35,
    ease: "power2.inOut",
    onComplete: hecho,
  });
}

/** Precio de cada clase que se vende en línea (A antes que B). */
const precios = computed(() =>
  [...props.s.clases].sort((a, b) => a.clase.localeCompare(b.clase)),
);
const conClaseB = computed(() => precios.value.some((c) => c.clase === "B"));

/** Libres y ocupados de todas las clases de la salida. */
const libres = computed(() =>
  props.s.clases.reduce((n, c) => n + Math.max(0, c.asientos - c.ocupados), 0),
);
const ocupados = computed(() =>
  props.s.clases.reduce((n, c) => n + c.ocupados, 0),
);
const pocos = computed(
  () => props.s.disponibles > 0 && props.s.disponibles <= 5,
);
/** Hora donde sube el cliente; sin ella (desconocida), nada: la del origen del bus no es la suya. */
const horaSube = computed(
  () => props.s.salida ?? (props.s.subeEnOrigen ? props.s.salidaInicio : null),
);
</script>
