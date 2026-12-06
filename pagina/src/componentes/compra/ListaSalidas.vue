<!--
  Un sentido (ida o regreso) dentro de la cuadrícula del buscador: el campo de
  su fecha (con su etiqueta como placeholder y, con asientos elegidos, la hora de
  su salida) y del ancho de origen y destino (sin valor de inicio, deshabilitado
  sin origen y destino; el regreso, desde el día de la ida) y, debajo, los números
  de los asientos elegidos y «Editar asientos», que vuelve a abrir el modal. En
  pantallas grandes esa línea va a un lado de la fecha, alineada con el destino.
  Al elegir la fecha se abre ya el modal (a pantalla
  completa en el teléfono) con la lista en esqueleto mientras se piden sus
  salidas; luego van como acordeón: al tocar una se abre su croquis. «Cancelar» (o cerrarlo) deja la fecha y los asientos
  como estaban antes de abrirlo; «Continuar la compra» se queda con lo elegido.
-->
<template>
  <div
    class="col-start-1 flex min-w-0 flex-col gap-1.5 lg:col-span-full lg:grid lg:grid-cols-subgrid lg:items-start"
  >
    <button
      :id="idCampo"
      type="button"
      class="fecha"
      :disabled="!conTramo"
      :aria-label="nombre"
      :aria-describedby="numeros ? `${idCampo}-leyenda` : undefined"
      aria-haspopup="dialog"
      :aria-expanded="calendarioAbierto"
      @click="calendario?.toggle($event)"
    >
      <icon name="calendar" size="1.15rem" class="shrink-0 text-marca-700" />
      <span
        class="min-w-0 truncate first-letter:uppercase"
        :class="{ 'text-muted-color': !dia }"
        >{{ dia ? textoDia : etiqueta }}</span
      >
      <span
        v-if="horaSalida"
        class="ml-auto shrink-0 whitespace-nowrap font-semibold text-acento-700"
        >{{ horaSalida }}</span
      >
      <icon
        name="chevron-down"
        size="1.1rem"
        class="shrink-0 text-muted-color"
        :class="{ 'ml-auto': !horaSalida }"
      />
    </button>
    <div
      v-if="numeros"
      class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 lg:col-start-3 lg:self-center"
    >
      <p
        :id="`${idCampo}-leyenda`"
        class="m-0 flex items-center gap-1.5 text-sm font-semibold text-acento-700"
      >
        <icon name="armchair" size="1rem" />{{ numeros }}
      </p>
      <button
        type="button"
        class="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-sm font-medium text-primary hover:underline"
        @click="editar"
      >
        <icon name="edit" size="1rem" />{{ t("salidas.editar") }}
      </button>
    </div>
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

  <Dialog
    :visible="modal"
    modal
    :draggable="false"
    class="w-[min(56rem,calc(100vw-1rem))] max-md:!m-0 max-md:!h-dvh max-md:!max-h-none max-md:!w-screen max-md:!rounded-none"
    :pt="{
      content: {
        class: 'flex flex-1 flex-col gap-0 md:gap-3 bg-surface-50 !pt-3',
      },
      footer: { class: 'border-t border-surface-200 !pt-4' },
    }"
    @update:visible="(v: boolean) => !v && cancelar()"
  >
    <template #header>
      <div class="min-w-0">
        <p class="m-0 text-sm font-medium text-muted-color">
          {{ etiqueta }}
        </p>
        <h2
          class="m-0 text-lg font-bold leading-snug text-marca-900 first-letter:uppercase"
        >
          {{ textoDia }}
        </h2>
      </div>
    </template>

    <!-- Mientras llegan las salidas de la fecha: la lista en esqueleto, con la forma de sus tarjetas. -->
    <ul
      v-if="cargandoLista"
      class="m-0 flex list-none flex-col gap-3 p-0"
      role="status"
      :aria-label="t('salidas.cargando')"
    >
      <li
        v-for="n in 3"
        :key="n"
        class="flex flex-col gap-3 border border-surface-200 bg-surface-0 p-4 md:flex-row md:items-center md:gap-5 md:rounded-2xl"
      >
        <div class="flex min-w-0 flex-1 flex-col gap-2.5">
          <div class="flex justify-between">
            <Skeleton width="3.5rem" height="1rem" />
            <Skeleton width="3.5rem" height="1rem" />
          </div>
          <div class="flex items-center gap-2">
            <Skeleton shape="circle" size="1.25rem" />
            <Skeleton height="0.25rem" class="flex-1" />
            <Skeleton shape="circle" size="1.25rem" />
          </div>
          <div class="flex justify-between">
            <Skeleton width="6rem" height="0.875rem" />
            <Skeleton width="6rem" height="0.875rem" />
          </div>
        </div>
        <div
          class="flex items-center justify-between gap-3 border-t border-dashed border-surface-300 pt-3 md:w-44 md:flex-col md:items-end md:border-t-0 md:border-l md:border-solid md:border-surface-200 md:pt-0 md:pl-5"
        >
          <Skeleton width="5rem" height="1.25rem" />
          <Skeleton width="8.5rem" height="2rem" border-radius="0.5rem" />
        </div>
      </li>
    </ul>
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
      <span
        class="grid size-10 shrink-0 place-items-center rounded-full bg-amber-100 text-amber-700"
        ><icon name="calendar-off" size="1.3rem" /></span
      >{{ t("salidas.ninguna") }}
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

    <template #footer>
      <div class="flex w-full flex-wrap justify-end gap-2">
        <Button
          type="button"
          severity="secondary"
          outlined
          :label="t('barra.cancelar')"
          @click="cancelar"
        />
        <Button
          type="button"
          :label="t('salidas.continuar')"
          :disabled="!viaje.elegida[sentido]?.asientos.length"
          @click="continuar"
        />
      </div>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, useId } from "vue";
import { useI18n } from "vue-i18n";
import type Popover from "primevue/popover";
import { mensajeDeError } from "@/errores";
import { ErrorPublico } from "@/api";
import { REGION, type Idioma } from "@/i18n";
import { desdeISO, diaISO, diaLargo, hora } from "@/modelo";
import type { Salida } from "@/tipos";
import { useViaje, type Eleccion, type Sentido } from "@/viaje";
import CroquisSalida from "./CroquisSalida.vue";
import TarjetaSalida from "./TarjetaSalida.vue";

const props = defineProps<{ sentido: Sentido }>();
const { t, te, locale } = useI18n();
const idCampo = `fecha-${props.sentido}-${useId()}`;
const viaje = useViaje();

const lista = computed(() => viaje.listas[props.sentido]);
const region = computed(() => REGION[locale.value as Idioma]);
const dia = computed(() =>
  props.sentido === "ida" ? viaje.busqueda.fecha : viaje.busqueda.regreso,
);
const textoDia = computed(() =>
  dia.value ? diaLargo(dia.value, region.value) : "",
);
/** Con origen y destino se puede elegir la fecha (y buscar sus salidas). */
const conTramo = computed(
  () => !!(viaje.busqueda.origen && viaje.busqueda.destino),
);
const etiqueta = computed(() =>
  t(props.sentido === "ida" ? "buscador.fechaIda" : "buscador.fechaRegreso"),
);

/** Los números de los asientos elegidos en este sentido (la línea bajo la fecha). */
const numeros = computed(() =>
  (viaje.elegida[props.sentido]?.asientos ?? []).map((a) => a.numero).join(", "),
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

/** Las salidas en el modal, y cómo estaba todo al abrirlo (para «Cancelar»). */
const modal = ref(false);
/** Las salidas de la fecha aún no llegan (o ni se han pedido: la búsqueda espera un instante). */
const cargandoLista = computed(
  () =>
    lista.value.cargando || lista.value.clave !== viaje.claveDe(props.sentido),
);
/** La hora de la salida elegida, en el campo de la fecha («≈» si es estimada). No se muestra mientras la lista es de otra fecha. */
const horaSalida = computed(() => {
  const e = viaje.elegida[props.sentido];
  if (!e || lista.value.clave !== viaje.claveDe(props.sentido)) return "";
  const s = e.salida;
  const h = hora(s.salida ?? s.salidaInicio, region.value);
  return s.subeEnOrigen ? h : `≈${h}`;
});
/** El nombre del campo para lectores de pantalla: la fecha y, con asientos elegidos, su hora. */
const nombre = computed(() =>
  dia.value
    ? [`${etiqueta.value}: ${textoDia.value}`, horaSalida.value]
        .filter(Boolean)
        .join(", ")
    : etiqueta.value,
);
let antes: {
  fecha: string | null;
  regreso: string | null;
  elegida: Record<Sentido, Eleccion | null>;
} | null = null;

/** Guarda cómo está todo (para «Cancelar») antes de abrir el modal. */
function recordar() {
  const { fecha, regreso } = viaje.busqueda;
  antes = { fecha, regreso, elegida: { ...viaje.elegida } };
}

function elegirDia(d: unknown) {
  if (!(d instanceof Date)) return;
  calendario.value?.hide();
  recordar();
  viaje.ponerFecha(props.sentido, diaISO(d));
  if (conTramo.value) modal.value = true;
}

/** Vuelve a abrir el modal con la salida elegida desplegada. */
function editar() {
  recordar();
  const e = viaje.elegida[props.sentido];
  if (e) viaje.abierta[props.sentido] = e.salida.id;
  modal.value = true;
}

/** Descarta lo elegido en el modal: la fecha y los asientos vuelven a como estaban. */
function cancelar() {
  if (antes) {
    Object.assign(viaje.busqueda, {
      fecha: antes.fecha,
      regreso: antes.regreso,
    });
    Object.assign(viaje.elegida, antes.elegida);
    // Ya: así se descarta la respuesta de la fecha descartada si aún no llegó.
    void viaje.buscar();
  }
  cerrar();
}

/** Se queda con los asientos elegidos (van a la compra). */
function continuar() {
  cerrar();
}

function cerrar() {
  antes = null;
  viaje.abierta[props.sentido] = null;
  modal.value = false;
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
/* Fecha del sentido: se ve como los demás campos del buscador y abre el calendario. */
.fecha {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  border: 1px solid var(--p-form-field-border-color);
  border-radius: var(--p-form-field-border-radius);
  background: var(--p-form-field-background);
  padding: var(--p-form-field-padding-y) var(--p-form-field-padding-x);
  color: var(--p-form-field-color);
  font: inherit;
  text-align: left;
  cursor: pointer;
  box-shadow: var(--p-form-field-shadow);
  transition: border-color 0.15s;
}
.fecha:hover:not(:disabled) {
  border-color: var(--p-form-field-hover-border-color);
}
.fecha:disabled {
  background: var(--p-form-field-disabled-background);
  color: var(--p-form-field-disabled-color);
  cursor: default;
}
.fecha:focus-visible {
  outline: 2px solid var(--color-acento-500);
  outline-offset: 2px;
}
</style>
