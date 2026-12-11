<!--
  Una salida de la lista. El recorrido del bus (`RecorridoSalida`) con las horas
  del viaje del cliente (ADR-030: «≈» las estimadas) y, si
  hace un tramo, el resto del recorrido tenue. Al lado, en una tarjeta ancha, o
  debajo, en una angosta (container queries sobre la tarjeta, no la ventana): el
  precio (si se vende la Clase B, el de cada planta: «Planta baja», «Planta alta») y
  el botón, con un globo de los asientos libres. Es el encabezado del acordeón: al tocarla se abre el panel
  con el croquis (slot por defecto): el botón «Elegir asiento» se estira sobre toda
  la cabecera.
-->
<template>
  <article
    class="tarjeta overflow-hidden rounded-none md:rounded-2xl border bg-surface-0 shadow-tarjeta transition-colors"
    :class="
      elegida
        ? 'border-2 border-acento-500 bg-acento-50 shadow-md ring-2 ring-acento-500/40'
        : abierta
          ? 'border-marca-700 ring-1 ring-marca-700'
          : 'border-surface-200'
    "
  >
    <!-- El botón (en «Elegir asiento») cubre toda la cabecera. -->
    <div class="cabecera" :class="{ 'cabecera--agotada': agotada }">
      <!-- Encima del botón (para los globos de las paradas): tocarlo también abre la salida. -->
      <div class="viaje" @click="alTocarViaje">
        <RecorridoSalida :id="`${idBase}-resumen`" :s="s" />
      </div>

      <span class="lado">
        <!-- Con Clase B, el precio de cada planta (B, la baja; A, la alta). -->
        <span class="precios">
          <template v-if="conClaseB">
            <span
              v-for="c in precios"
              :key="c.clase"
              class="precio precio--clase"
            >
              <span class="precio__clase">{{
                c.clase === "B"
                  ? t("croquis.plantaBaja")
                  : t("croquis.plantaAlta")
              }}</span>
              <span class="precio__importe">{{ c.precio.texto }}</span>
            </span>
          </template>
          <span v-else class="precio"
            ><span class="precio__importe">{{ s.desde.texto }}</span></span
          >
        </span>

        <!-- Lo elegido aquí, agotada o los últimos libres. -->
        <span v-if="elegida || agotada || pocos" class="cupo">
          <span
            v-if="elegida"
            class="inline-flex items-center gap-1 font-semibold text-acento-700"
          >
            <icon name="armchair" size="0.95rem" />{{ t("salidas.elegida") }} ·
            {{ elegida }}
          </span>
          <span v-else-if="agotada" class="font-semibold text-red-700">{{
            t("salidas.agotado")
          }}</span>
          <span v-else class="font-semibold text-acento-700">{{
            t("salidas.ultimos")
          }}</span>
        </span>

        <h3 class="accion-titulo">
          <button
            :id="`${idBase}-cab`"
            type="button"
            class="accion"
            :aria-expanded="abierta"
            :aria-controls="`${idBase}-panel`"
            :aria-describedby="`${idBase}-resumen`"
            :disabled="agotada"
            @click="emit('alternar')"
          >
            <icon name="armchair" size="1rem" />{{
              abierta ? t("salidas.ocultar") : t("salidas.elegir")
            }}
            <span
              v-if="!agotada"
              class="libres"
              :title="t('salidas.libresCupo', libres)"
              ><span aria-hidden="true">{{ libres }}</span
              ><span class="sr-only">{{
                t("salidas.libresCupo", libres)
              }}</span></span
            >
            <!-- <icon
              :name="abierta ? 'chevron-up' : 'chevron-down'"
              size="1rem"
            /> -->
          </button>
        </h3>
      </span>
    </div>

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
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import type { Salida } from "@/tipos";
import RecorridoSalida from "./RecorridoSalida.vue";

const props = defineProps<{
  s: Salida;
  abierta: boolean;
  /** Números de asiento elegidos aquí, p. ej. "3, 4". */ elegida?:
    string | null;
}>();
const emit = defineEmits<{ alternar: [] }>();
const { t } = useI18n();

const idBase = computed(() => `salida-${props.s.id}-${props.s.trayecto}`);
const agotada = computed(() => props.s.disponibles <= 0);

/**
 * gsap solo hace falta al abrir una salida: se pide entonces y no va en el
 * chunk del inicio (el primer pintado de la página). El mapa de rutas, que
 * también lo usa, suele haberlo bajado antes.
 */
const conGsap = () => import("gsap").then((m) => m.gsap);

// Acordeón suave: el panel crece desde 0 (altura y opacidad) y se pliega al cerrar.
function alEntrar(el: Element, hecho: () => void) {
  const panel = el as HTMLElement;
  // Plegado en el acto: la primera vez gsap todavía puede estar bajando.
  panel.style.height = "0px";
  panel.style.opacity = "0";
  void conGsap().then(
    (gsap) =>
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
      ),
    () => {
      // Sin red para el chunk: se abre sin animación.
      panel.style.height = "";
      panel.style.opacity = "";
      hecho();
    },
  );
}
function alSalir(el: Element, hecho: () => void) {
  void conGsap().then(
    (gsap) =>
      gsap.to(el, {
        height: 0,
        opacity: 0,
        duration: 0.35,
        ease: "power2.inOut",
        onComplete: hecho,
      }),
    hecho,
  );
}

function alTocarViaje() {
  if (!agotada.value) emit("alternar");
}

/** Precio de cada clase que se vende en línea (A antes que B). */
const precios = computed(() =>
  [...props.s.clases].sort((a, b) => a.clase.localeCompare(b.clase)),
);
const conClaseB = computed(() => precios.value.some((c) => c.clase === "B"));

/** Asientos libres de todas las clases de la salida. */
const libres = computed(() =>
  props.s.clases.reduce((n, c) => n + Math.max(0, c.asientos - c.ocupados), 0),
);
const pocos = computed(
  () => props.s.disponibles > 0 && props.s.disponibles <= 5,
);
</script>

<style scoped>
/* La tarjeta es el contenedor: su ancho decide si el precio va al lado o debajo del recorrido. */
.tarjeta {
  container: salida / inline-size;
}
.cabecera {
  position: relative;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  row-gap: 0.625rem;
  padding: 0.75rem 0.875rem;
  color: var(--p-text-color);
  cursor: pointer;
}
.cabecera--agotada {
  cursor: not-allowed;
  opacity: 0.6;
}
.viaje {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-width: 0;
}
.accion-titulo {
  grid-area: accion;
  justify-self: end;
  margin: 0;
  font: inherit;
}
/* El botón cubre toda la cabecera (se toca en cualquier parte). */
.accion::after {
  content: "";
  position: absolute;
  inset: 0;
  border-radius: 1rem;
}
.accion:focus-visible {
  outline: none;
}
.accion:focus-visible::after {
  outline: 2px solid var(--color-acento-500);
  outline-offset: -3px;
}
.accion:disabled {
  cursor: not-allowed;
}
/* Globo con los asientos libres, al final del botón (no se posiciona: el ::after del botón cubre la cabecera). */
.libres {
  min-width: 1.35rem;
  height: 1.35rem;
  margin-right: -0.25rem;
  padding: 0 0.4rem;
  border-radius: 999px;
  background: var(--color-marca-700);
  color: #fff;
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1.35rem;
  text-align: center;
  font-variant-numeric: tabular-nums;
}

/* Angosta: debajo del recorrido, el precio a la izquierda y el botón a la derecha; los libres, abajo. */
.lado {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  grid-template-areas:
    "precios accion"
    "cupo cupo";
  align-items: center;
  column-gap: 0.75rem;
  row-gap: 0.125rem;
  padding-top: 0.625rem;
  border-top: 1px dashed var(--p-surface-300);
}
.precios {
  grid-area: precios;
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: 0.875rem;
}
.precio {
  display: inline-flex;
  align-items: baseline;
  gap: 0.375rem;
  white-space: nowrap;
}
.precio__importe {
  /*font-size: 1.25rem;*/
  font-weight: 600;
  line-height: 1.3;
  font-variant-numeric: tabular-nums;
  color: var(--p-slate-700);
}
.precio--clase .precio__importe {
  font-size: 1rem;
}
.precio__clase {
  font-size: 0.75rem;
  font-weight: 500;
  color: var(--p-slate-600);
}
.cupo {
  grid-area: cupo;
  display: flex;
  flex-wrap: wrap;
  column-gap: 0.5rem;
  font-size: 0.8125rem;
  color: var(--p-slate-600);
}
.accion {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--p-surface-200);
  border-radius: 0.5rem;
  background-color: var(--p-surface-50);
  box-shadow: var(--shadow-md);
  /*background: #fff;*/
  font-size: 0.875rem;
  font-weight: 500;
  /*color: var(--p-surface-0);*/
  color: var(--p-slate-700);
  white-space: nowrap;
  font-family: inherit;
  cursor: inherit;
}

@container salida (width >= 28rem) {
  .cabecera {
    padding: 1rem;
  }
}
/* Ancha: el recorrido a la izquierda y, a la derecha, el precio, los libres y el botón en columna. */
@container salida (width >= 42rem) {
  .cabecera {
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 1.25rem;
    padding: 1rem 1.25rem;
  }
  .lado {
    grid-template-columns: auto;
    grid-template-areas:
      "precios"
      "cupo"
      "accion";
    justify-items: end;
    row-gap: 0.25rem;
    min-width: 10.5rem;
    padding: 0.125rem 0 0.125rem 1.25rem;
    border-top: 0;
    border-left: 1px solid var(--p-surface-200);
    text-align: right;
  }
  .precios {
    flex-direction: column;
    align-items: flex-end;
  }
  .cupo {
    justify-content: flex-end;
  }
  .accion-titulo {
    margin-top: 0.375rem;
  }
}
</style>
