<!--
  Resumen de la compra en el pago: cuánto tiempo queda para pagar, cada viaje
  (ida y regreso) como una tarjeta con la ruta, la fecha y hora de subida y
  los asientos con su precio, y el total. Debajo del total, la moneda en que
  se cobra la tarjeta (`v-model:moneda`): quetzales por defecto o dólares con
  la tasa de la configuración; la factura sale siempre en quetzales.
-->
<template>
  <div class="flex flex-col gap-4">
    <!-- Tiempo para pagar: arriba, con una barra que se vacía. -->
    <div
      v-if="!carrito.vacio"
      class="rounded-xl border px-3 py-2.5"
      :class="
        poco
          ? 'border-amber-300 bg-amber-50 text-amber-900'
          : 'border-marca-100 bg-marca-50 text-marca-900'
      "
      role="timer"
      :aria-label="t('pago.tiempoAria', { tiempo: tiempo.texto })"
    >
      <div class="flex items-center justify-between gap-2 text-sm">
        <span class="flex items-center gap-1.5 font-medium"
          ><icon name="timer" size="1.05rem" />{{
            t("pago.tiempoTitulo")
          }}</span
        >
        <span class="text-base font-bold tabular-nums">{{ tiempo.texto }}</span>
      </div>
      <div class="mt-2 h-1.5 overflow-hidden rounded-full bg-white/80">
        <div
          class="h-full rounded-full transition-[width] duration-1000 ease-linear"
          :class="poco ? 'bg-amber-500' : 'bg-marca-700'"
          :style="{ width: `${avance}%` }"
        />
      </div>
      <p class="m-0 mt-1.5 text-xs opacity-80">{{ t("pago.tiempoAyuda") }}</p>
    </div>

    <!-- Un viaje por tarjeta. -->
    <article
      v-for="(v, i) in carrito.viajes"
      :key="`${v.salida.id}-${v.trayecto.id}`"
    >
      <header
        v-if="carrito.viajes.length === 2"
        class="flex items-center gap-1.5 pb-2 text-xs font-bold uppercase tracking-wide"
        :class="i === 0 ? 'text-marca-700' : 'text-acento-700'"
      >
        <icon
          :name="i === 0 ? 'arrow-right' : 'arrow-back-up'"
          size="0.95rem"
        />{{ t(i === 0 ? "salidas.ida" : "salidas.regreso") }}
      </header>

      <div class="flex flex-col gap-3">
        <!--
          Ruta como una carretera que sale del origen y llega al destino sin tocarlos: el bus
          sale del origen (hacia la izquierda), dobla, baja por la carretera y dobla para entrar
          al destino.
        -->
        <ol class="m-0 flex list-none flex-col p-0">
          <li class="relative pb-8 pl-16">
            <span
              class="carretera text-marca-700 opacity-50"
              aria-hidden="true"
            >
              <icon
                name="bus-lado"
                class="carretera__bus carretera__bus--origen -scale-x-100"
              />
              <icon
                name="bus-lado"
                class="carretera__bus carretera__bus--medio rotate-90"
              />
              <icon
                name="bus-lado"
                class="carretera__bus carretera__bus--destino"
              />
            </span>
            <div class="min-w-0">
              <div class="font-semibold leading-snug">
                {{ v.trayecto.origen }}
              </div>
              <div class="text-sm text-muted-color">
                <HoraSubida :s="v.salida" />
              </div>
            </div>
          </li>
          <li class="pl-16">
            <div class="min-w-0">
              <div class="font-semibold leading-snug">
                {{ v.trayecto.destino }}
              </div>
              <div v-if="v.salida.llegada" class="text-sm text-muted-color">
                {{ t("salidas.llega") }} {{ hora(v.salida.llegada, region) }}
              </div>
            </div>
          </li>
        </ol>

        <!-- Croquis en miniatura: los asientos del cliente marcados y numerados; el resto, gris. -->
        <div v-if="croquis[v.salida.id]" class="mx-auto">
          <BusMap
            :elementos="croquis[v.salida.id] ?? []"
            :estado="(a) => estadoAsiento(v, a.id)"
            :etiquetas="false"
            tamano="xs"
            class="mx-auto justify-center"
          >
            <template #celda="{ elemento }">
              <span v-if="elemento?.tipo === 'asiento'" class="relative block">
                <SeatGlyph :clase="elemento.clase" :estado="estadoAsiento(v, elemento.id)" :con-numero="false" />
                <span
                  v-if="estadoAsiento(v, elemento.id) === 'seleccionado'"
                  class="pointer-events-none absolute -top-3 left-1/2 -translate-x-1/2 rounded bg-marca-700 px-1 text-[0.6rem] font-bold leading-4 text-white"
                  >{{ elemento.numero }}</span
                >
              </span>
              <SignalGlyph v-else-if="elemento" :tipo="elemento.tipo" />
            </template>
          </BusMap>
        </div>

        <div
          v-if="carrito.viajes.length > 1"
          class="flex justify-between border-t border-dashed border-surface-200 pt-2 text-sm"
        >
          <span class="text-muted-color">{{ t("pago.subtotal") }}</span><span
            class="font-semibold tabular-nums"
            >{{ v.total.texto }}</span
          >
        </div>
      </div>
    </article>

    <!-- Moneda del cobro -->
    <div v-if="dolares" class="flex flex-col gap-1.5">
      <span id="pago-moneda" class="text-sm font-medium">{{
        t("pago.moneda")
      }}</span>
      <div
        class="grid grid-cols-2 gap-1 rounded-xl bg-surface-100 p-1"
        role="radiogroup"
        aria-labelledby="pago-moneda"
      >
        <button
          v-for="m in monedas"
          :key="m.valor"
          type="button"
          role="radio"
          :aria-checked="moneda === m.valor"
          :disabled="bloqueada"
          class="moneda"
          :class="{ 'moneda--activa': moneda === m.valor }"
          @click="moneda = m.valor"
        >
          <span class="font-semibold">{{ m.simbolo }}</span>
          <span>{{ t(m.etiqueta) }}</span>
        </button>
      </div>
    </div>

    <!-- Total -->
    <div class="rounded-xl bg-marca-900 px-4 py-3 text-white">
      <div class="flex items-baseline justify-between gap-2">
        <span class="font-medium">{{ t("pago.total") }}</span>
        <span class="text-2xl font-bold tabular-nums">{{
          totalCobro?.texto ?? "—"
        }}</span>
      </div>
      <p class="m-0 mt-0.5 text-right text-xs opacity-80">
        {{
          t(
            "pago.totalDetalle",
            { asientos: carrito.asientos },
            carrito.asientos,
          )
        }}
      </p>
      <div
        v-if="enDolares"
        class="mt-2 border-t border-white/20 pt-2 text-xs leading-relaxed opacity-90"
      >
        <p class="m-0 flex items-start gap-1">
          <icon name="info" size="0.9rem" class="mt-px" />{{
            t("pago.facturaQuetzales")
          }}
        </p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, reactive, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import * as api from "@/api";
import { useCarrito } from "@/carrito";
import HoraSubida from "@/componentes/HoraSubida.vue";
import type { ElementoCroquis, EstadoAsiento } from "@/core/croquis/types";
import { REGION, type Idioma } from "@/i18n";
import { hora, restante } from "@/modelo";
import BusMap from "@/shared/bus-map/BusMap.vue";
import SeatGlyph from "@/shared/bus-map/SeatGlyph.vue";
import SignalGlyph from "@/shared/bus-map/SignalGlyph.vue";
import type { MonedaPago, ViajeCarrito } from "@/tipos";
import { useViaje } from "@/viaje";

/** `bloqueada`: mientras se cobra no se cambia la moneda. */
defineProps<{ bloqueada?: boolean }>();
const moneda = defineModel<MonedaPago>("moneda", { default: "GTQ" });
const emit = defineEmits<{ vencio: [] }>();
const { t, locale } = useI18n();
const carrito = useCarrito();

/** El croquis de cada salida del carrito (la miniatura); sin él, la salida no se dibuja. */
const croquis = reactive<Record<number, ElementoCroquis[]>>({});
watch(
  () => carrito.viajes,
  (viajes) => {
    for (const v of viajes) {
      if (croquis[v.salida.id]) continue;
      api
        .salida(v.salida.id, v.trayecto.id, null)
        .then((d) => (croquis[v.salida.id] = d.croquis))
        .catch(() => {});
    }
  },
  { immediate: true },
);
/** Lo elegido por el cliente en esa salida se marca; el resto del bus va gris. */
function estadoAsiento(v: ViajeCarrito, id: number | null | undefined): EstadoAsiento {
  return id != null && v.asientos.some((a) => a.asiento === id) ? "seleccionado" : "bloqueado";
}
const viaje = useViaje();
const region = computed(() => REGION[locale.value as Idioma]);
const ahora = ref(Date.now());
const reloj = setInterval(() => {
  ahora.value = Date.now();
  if (!carrito.vacio && tiempo.value.segundos === 0) emit("vencio");
}, 1000);
onBeforeUnmount(() => clearInterval(reloj));

const tiempo = computed(() =>
  restante(carrito.carrito?.expira ?? null, ahora.value),
);
const poco = computed(() => tiempo.value.segundos < 120);
/** La barra se vacía en el tiempo de apartado (si se extendió mientras paga, empieza llena). */
const avance = computed(() => {
  const total = (viaje.catalogos?.reservaMinutos ?? 15) * 60;
  return Math.max(0, Math.min(100, (tiempo.value.segundos / total) * 100));
});

const monedas = [
  { valor: "GTQ" as const, simbolo: "Q", etiqueta: "pago.quetzales" },
  { valor: "USD" as const, simbolo: "US$", etiqueta: "pago.dolares" },
];
const dolares = computed(() => carrito.carrito?.totalDolares ?? null);
const enDolares = computed(() => moneda.value === "USD" && !!dolares.value);
const totalCobro = computed(
  () => (enDolares.value ? dolares.value : carrito.carrito?.total) ?? null,
);
</script>

<style scoped>
/*
 * Carretera del origen al destino con forma de «[»: baja por la izquierda y dobla en 90° hacia
 * cada estación. La orilla de afuera es el borde de la caja, la de adentro ::before y la línea
 * del centro, punteada, ::after. Cada brazo va a la altura de la primera línea del nombre
 * (text-base con leading-snug: su centro está a 0.6875rem) y el de abajo cae en el destino, que
 * empieza donde termina este <li>.
 */
.carretera {
  --ancho: 0.75rem;
  --curva: 1rem;
  position: absolute;
  top: calc(0.6875rem - var(--ancho) / 2);
  bottom: calc(-0.6875rem - var(--ancho) / 2);
  left: 0.25rem;
  /* Hasta un poco antes del nombre: no toca la estación. */
  width: 3.375rem;
  border: 2px solid var(--p-surface-300);
  border-right: 0;
  border-radius: var(--curva) 0 0 var(--curva);
  /* Los buses quedan sobre ::after sin subir sobre el resto de la página. */
  isolation: isolate;
}
.carretera::before,
.carretera::after {
  content: "";
  position: absolute;
  border: 2px solid var(--p-surface-300);
  border-right: 0;
}
.carretera::before {
  inset: calc(var(--ancho) - 4px) 0 calc(var(--ancho) - 4px)
    calc(var(--ancho) - 4px);
  border-radius: calc(var(--curva) - var(--ancho) + 2px) 0 0
    calc(var(--curva) - var(--ancho) + 2px);
}
.carretera::after {
  inset: calc(var(--ancho) / 2 - 3px) 0 calc(var(--ancho) / 2 - 3px)
    calc(var(--ancho) / 2 - 3px);
  border-style: dashed;
  border-radius: calc(var(--curva) - var(--ancho) / 2 + 1px) 0 0
    calc(var(--curva) - var(--ancho) / 2 + 1px);
}
.carretera__bus {
  position: absolute;
  z-index: 1;
  /* Tapa las líneas de la carretera: no se ven a través de las ventanas. */
  background: var(--p-content-background);
}
/* Los de los extremos, al final de cada brazo: entre la curva y el bus queda un tramo de carretera. */
.carretera__bus--origen {
  top: calc(var(--ancho) / 2 - 2px);
  right: 0;
  translate: 0 -50%;
}
.carretera__bus--medio {
  top: 50%;
  left: calc(var(--ancho) / 2 - 2px);
  translate: -50% -50%;
}
.carretera__bus--destino {
  bottom: calc(var(--ancho) / 2 - 2px);
  right: 0;
  translate: 0 50%;
}
.moneda {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.375rem;
  border: 0;
  border-radius: 0.6rem;
  background: transparent;
  padding: 0.5rem 0.75rem;
  color: var(--p-text-muted-color);
  font-size: 0.875rem;
  cursor: pointer;
  transition:
    background-color 0.15s,
    color 0.15s,
    box-shadow 0.15s;
}
.moneda:hover:not(:disabled):not(.moneda--activa) {
  color: var(--color-marca-700);
}
.moneda--activa {
  background: var(--p-content-background);
  color: var(--color-marca-900);
  box-shadow: 0 1px 3px rgb(15 23 42 / 0.15);
}
.moneda:disabled {
  cursor: not-allowed;
  opacity: 0.6;
}
.moneda:focus-visible {
  outline: 2px solid var(--color-acento-500);
  outline-offset: 2px;
}
</style>
