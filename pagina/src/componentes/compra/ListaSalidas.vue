<!--
  Salidas de un sentido (ida o regreso) para la fecha elegida, como
  acordeón: al tocar una se abre su croquis debajo. La fecha de cada sentido
  se elige aquí, sobre su lista (el regreso, desde el día de la ida).
-->
<template>
  <section :aria-labelledby="`lista-${sentido}`" class="flex flex-col gap-3">
    <header class="flex flex-wrap items-end justify-between gap-2">
      <div class="min-w-0 flex-1">
        <p
          v-if="viaje.busqueda.idaVuelta"
          class="mb-3 flex items-center gap-1.5 text-xl font-bold uppercase tracking-wide"
          :class="sentido === 'ida' ? 'text-marca-700' : 'text-acento-700'"
        >
          <icon
            :name="sentido === 'ida' ? 'arrow-right' : 'arrow-back-up'"
            size="0.95rem"
          />{{ t(`salidas.${sentido}`) }}
        </p>
        <h2
          :id="`lista-${sentido}`"
          class="m-0 text-sm font-semibold text-surface-600 leading-snug"
        >
          <template v-if="nombres">{{ t("salidas.titulo", nombres) }}</template>
        </h2>
        <button
          type="button"
          class="fecha mt-2"
          :aria-label="`${t(sentido === 'ida' ? 'buscador.fechaIda' : 'buscador.fechaRegreso')}: ${textoDia}`"
          aria-haspopup="dialog"
          :aria-expanded="calendarioAbierto"
          @click="calendario?.toggle($event)"
        >
          <icon name="calendar" size="1.15rem" class="text-marca-700" />
          <span class="min-w-0 truncate first-letter:uppercase">{{ textoDia }}</span>
          <icon name="chevron-down" size="1.1rem" class="ml-auto text-muted-color" />
        </button>
        <Popover
          ref="calendario"
          @show="calendarioAbierto = true"
          @hide="calendarioAbierto = false"
        >
          <DatePicker
            :model-value="fecha"
            inline
            :min-date="minimo"
            :max-date="limite"
            @update:model-value="elegirDia"
          />
        </Popover>
      </div>
    </header>

    <p
      v-if="sentido === 'regreso' && !viaje.busqueda.regreso"
      class="panel m-0 flex items-center gap-2 text-sm text-muted-color"
    >
      <icon name="calendar-repeat" />{{ t("salidas.elijaRegreso") }}
    </p>
    <template v-else-if="lista.cargando && !lista.salidas.length">
      <Skeleton v-for="n in 3" :key="n" height="7.5rem" border-radius="1rem" />
    </template>
    <Message v-else-if="lista.error" severity="error" :closable="false">
      {{ mensajeError }}
      <Button
        :label="t('comun.reintentar')"
        size="small"
        text
        class="ml-1"
        @click="viaje.cargar(sentido)"
      />
    </Message>
    <p
      v-else-if="!lista.salidas.length"
      class="panel m-0 flex items-center gap-3 !border-amber-300 !bg-amber-50 text-[0.95rem] font-medium text-amber-950"
      role="status"
    >
      <span class="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700"><icon name="calendar-off" size="1.3rem" /></span>{{ t("salidas.ninguna") }}
    </p>
    <ul
      v-else
      class="m-0 flex list-none flex-col gap-3 p-0"
      :aria-busy="lista.cargando"
    >
      <li v-for="s in lista.salidas" :key="`${s.id}-${s.trayecto}`">
        <TarjetaSalida
          :s="s"
          :abierta="viaje.abierta[sentido] === s.id"
          :elegida="elegidaEn(s)"
          @alternar="alternar(s)"
        >
          <CroquisSalida :sentido="sentido" :salida="s" />
        </TarjetaSalida>
      </li>
    </ul>
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, ref } from "vue";
import { useI18n } from "vue-i18n";
import type Popover from "primevue/popover";
import { mensajeDeError } from "@/errores";
import { ErrorPublico } from "@/api";
import { REGION, type Idioma } from "@/i18n";
import { desdeISO, diaISO, diaLargo } from "@/modelo";
import type { Salida } from "@/tipos";
import { useViaje, type Sentido } from "@/viaje";
import CroquisSalida from "./CroquisSalida.vue";
import TarjetaSalida from "./TarjetaSalida.vue";

const props = defineProps<{
  sentido: Sentido;
  nombres: { origen: string; destino: string } | null;
}>();
const { t, te, locale } = useI18n();
const viaje = useViaje();

const lista = computed(() => viaje.listas[props.sentido]);
const region = computed(() => REGION[locale.value as Idioma]);
const dia = computed(() =>
  props.sentido === "ida" ? viaje.busqueda.fecha : viaje.busqueda.regreso,
);
const textoDia = computed(() =>
  dia.value ? diaLargo(dia.value, region.value) : t("buscador.fechaPlaceholder"),
);

const calendario = ref<InstanceType<typeof Popover> | null>(null);
const calendarioAbierto = ref(false);
const fecha = computed(() => (dia.value ? desdeISO(dia.value) : null));
const hoy = new Date(new Date().setHours(0, 0, 0, 0));
/** La venta en línea se abre con este margen (no hay salidas programadas más lejos). */
const limite = new Date(new Date(hoy).setDate(hoy.getDate() + 120));
/** El regreso, desde el día de la ida. */
const minimo = computed(() =>
  props.sentido === "regreso" && viaje.busqueda.fecha
    ? (desdeISO(viaje.busqueda.fecha) ?? hoy)
    : hoy,
);

function elegirDia(d: unknown) {
  if (!(d instanceof Date)) return;
  viaje.ponerFecha(props.sentido, diaISO(d));
  calendario.value?.hide();
}
const mensajeError = computed(() => {
  const e = lista.value.error;
  return e
    ? mensajeDeError(new ErrorPublico(e.mensaje, e.codigo, 0), t, te).titulo
    : "";
});

function elegidaEn(s: Salida): string | null {
  const e = viaje.elegida[props.sentido];
  return e && e.salida.id === s.id && e.salida.trayecto === s.trayecto
    ? e.asientos.map((a) => a.numero).join(", ")
    : null;
}

async function alternar(s: Salida) {
  viaje.abrir(props.sentido, s.id);
  if (viaje.abierta[props.sentido] !== s.id) return;
  await nextTick();
  document
    .getElementById(`salida-${s.id}-${s.trayecto}-cab`)
    ?.scrollIntoView({ behavior: "smooth", block: "start" });
}
</script>

<style scoped>
/* Fecha del sentido: se ve como un campo y abre el calendario. */
.fecha {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  max-width: 20rem;
  border: 1px solid var(--p-surface-300);
  border-radius: var(--p-form-field-border-radius, 0.5rem);
  background: var(--p-content-background);
  padding: 0.55rem 0.75rem;
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.95rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
  box-shadow: 0 1px 2px rgb(15 23 42 / 0.06);
  transition: border-color 0.15s;
}
.fecha:hover {
  border-color: var(--color-marca-700);
}
.fecha:focus-visible {
  outline: 2px solid var(--color-acento-500);
  outline-offset: 2px;
}
</style>
