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
      :class="poco ? 'border-amber-300 bg-amber-50 text-amber-900' : 'border-marca-100 bg-marca-50 text-marca-900'"
      role="timer"
      :aria-label="t('pago.tiempoAria', { tiempo: tiempo.texto })"
    >
      <div class="flex items-center justify-between gap-2 text-sm">
        <span class="flex items-center gap-1.5 font-medium"><icon name="timer" size="1.05rem" />{{ t("pago.tiempoTitulo") }}</span>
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
      class="overflow-hidden rounded-xl border border-surface-200"
    >
      <header
        class="flex items-center justify-between gap-2 px-3 py-2 text-xs font-bold uppercase tracking-wide"
        :class="i === 0 ? 'bg-marca-50 text-marca-700' : 'bg-acento-50 text-acento-700'"
      >
        <span class="flex items-center gap-1.5"
          ><icon :name="i === 0 ? 'arrow-right' : 'arrow-back-up'" size="0.95rem" />{{
            t(i === 0 ? "salidas.ida" : "salidas.regreso")
          }}</span
        >
        <span v-if="v.salida.empresa" class="font-semibold normal-case tracking-normal opacity-80">{{ v.salida.empresa }}</span>
      </header>

      <div class="flex flex-col gap-3 px-3 py-3">
        <!-- Ruta: de dónde sale y a dónde llega, como una línea con dos paradas. -->
        <ol class="m-0 flex list-none flex-col p-0">
          <li class="relative flex gap-3 pb-3">
            <span class="relative flex w-3 shrink-0 justify-center pt-1.5" aria-hidden="true">
              <span class="z-[1] size-3 rounded-full border-2 border-marca-700 bg-white" />
              <span class="absolute bottom-[-0.375rem] top-4 w-0.5 bg-marca-100" />
            </span>
            <div class="min-w-0">
              <div class="font-semibold leading-snug">{{ v.trayecto.origen }}</div>
              <div class="text-sm text-muted-color"><HoraSubida :s="v.salida" /></div>
            </div>
          </li>
          <li class="flex gap-3">
            <span class="flex w-3 shrink-0 justify-center pt-1.5" aria-hidden="true">
              <span class="size-3 rounded-full bg-marca-700" />
            </span>
            <div class="min-w-0">
              <div class="font-semibold leading-snug">{{ v.trayecto.destino }}</div>
              <div v-if="v.salida.llegada" class="text-sm text-muted-color">
                {{ t("salidas.llega") }} {{ hora(v.salida.llegada, region) }}
              </div>
            </div>
          </li>
        </ol>

        <!-- Asientos -->
        <div>
          <p class="m-0 mb-1.5 text-xs font-semibold uppercase tracking-wide text-muted-color">
            {{ t("pago.asientos", v.asientos.length) }}
          </p>
          <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
            <li
              v-for="a in v.asientos"
              :key="a.asiento"
              class="flex items-center justify-between gap-2 rounded-lg bg-surface-50 px-2 py-1 text-sm"
            >
              <span class="flex items-center gap-2">
                <span class="grid h-6 min-w-6 place-items-center rounded-md bg-marca-700 px-1 text-xs font-bold text-white tabular-nums">{{
                  a.numero
                }}</span>
                <span>
                  {{ t("pago.asiento", { numero: a.numero }) }}
                  <span class="text-xs text-muted-color">· {{ t(a.clase === "B" ? "salidas.claseB" : "salidas.claseA") }}</span>
                </span>
              </span>
              <span class="font-medium tabular-nums">{{ a.precio.texto }}</span>
            </li>
          </ul>
        </div>

        <div
          v-if="carrito.viajes.length > 1"
          class="flex justify-between border-t border-dashed border-surface-200 pt-2 text-sm"
        >
          <span class="text-muted-color">{{ t("pago.subtotal") }}</span
          ><span class="font-semibold tabular-nums">{{ v.total.texto }}</span>
        </div>
      </div>
    </article>

    <!-- Moneda del cobro -->
    <div v-if="dolares" class="flex flex-col gap-1.5">
      <span id="pago-moneda" class="text-sm font-medium">{{ t("pago.moneda") }}</span>
      <div class="grid grid-cols-2 gap-1 rounded-xl bg-surface-100 p-1" role="radiogroup" aria-labelledby="pago-moneda">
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
        <span class="text-2xl font-bold tabular-nums">{{ totalCobro?.texto ?? "—" }}</span>
      </div>
      <p class="m-0 mt-0.5 text-right text-xs opacity-80">
        {{ t("pago.totalDetalle", { asientos: carrito.asientos }, carrito.asientos) }}
      </p>
      <div v-if="enDolares" class="mt-2 border-t border-white/20 pt-2 text-xs leading-relaxed opacity-90">
        <div class="flex justify-between gap-2">
          <span>{{ t("pago.equivale") }}</span><span class="tabular-nums">{{ carrito.carrito?.total?.texto }}</span>
        </div>
        <div class="flex justify-between gap-2">
          <span>{{ t("pago.tasa") }}</span><span class="tabular-nums">{{ t("pago.tasaValor", { tasa: tasaTexto }) }}</span>
        </div>
        <p class="m-0 mt-1 flex items-start gap-1"><icon name="info" size="0.9rem" class="mt-px" />{{ t("pago.facturaQuetzales") }}</p>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useCarrito } from "@/carrito";
import HoraSubida from "@/componentes/HoraSubida.vue";
import { REGION, type Idioma } from "@/i18n";
import { hora, restante } from "@/modelo";
import type { MonedaPago } from "@/tipos";
import { useViaje } from "@/viaje";

/** `bloqueada`: mientras se cobra no se cambia la moneda. */
defineProps<{ bloqueada?: boolean }>();
const moneda = defineModel<MonedaPago>("moneda", { default: "GTQ" });
const emit = defineEmits<{ vencio: [] }>();
const { t, locale } = useI18n();
const carrito = useCarrito();
const viaje = useViaje();
const region = computed(() => REGION[locale.value as Idioma]);
const ahora = ref(Date.now());
const reloj = setInterval(() => {
  ahora.value = Date.now();
  if (!carrito.vacio && tiempo.value.segundos === 0) emit("vencio");
}, 1000);
onBeforeUnmount(() => clearInterval(reloj));

const tiempo = computed(() => restante(carrito.carrito?.expira ?? null, ahora.value));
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
const totalCobro = computed(() => (enDolares.value ? dolares.value : carrito.carrito?.total) ?? null);
const tasaTexto = computed(() => {
  const tasa = Number(carrito.carrito?.tasaDolar ?? 0);
  return tasa.toLocaleString(region.value, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
});
</script>

<style scoped>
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
