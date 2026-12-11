<!--
  Origen, destino (agrupados por departamento) e ida y vuelta. Edita
  `useViaje().busqueda`; la página busca al cambiar cualquier campo. En la
  misma cuadrícula (slot), la fecha de cada sentido con sus salidas
  (`ListaSalidas`): la fecha, del ancho de origen y destino.
-->
<template>
  <form class="flex flex-col gap-3 py-2 pt-5 md:py-4" @submit.prevent>
    <div
      class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-2 gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto]"
    >
      <label class="col-start-1 flex min-w-0 flex-col gap-1.5">
        <SelectorEstacion
          v-model="busqueda.origen"
          :grupos="gruposOrigen"
          :placeholder="t('buscador.origenPlaceholder')"
          :cargando="cargandoOrigenes"
          :input-id="`${id}-origen`"
          @update:model-value="cambioOrigen"
          @abrir="empezar"
        />
      </label>
      <!--
      <Button
        type="button"
        severity="secondary"
        rounded
        outlined
        class="col-start-2 row-start-1 row-end-3 self-center !size-10 !p-0 lg:row-end-auto lg:mb-0.5 lg:self-end"
        :aria-label="t('buscador.invertir')"
        :title="t('buscador.invertir')"
        :disabled="!busqueda.origen || !busqueda.destino"
        @click="invertir"
      >
        <icon name="arrows-exchange" class="rotate-90 lg:rotate-0" />
      </Button> -->

      <label
        class="col-start-1 flex min-w-0 flex-col gap-1.5 lg:col-start-3 lg:row-start-1"
      >
        <SelectorEstacion
          v-model="busqueda.destino"
          :grupos="gruposDestino"
          :placeholder="t('buscador.destinoPlaceholder')"
          :vacio="t('buscador.sinDestinos')"
          :disabled="!busqueda.origen"
          :cargando="cargandoDestinos"
          :input-id="`${id}-destino`"
        />
      </label>

      <!-- Debajo de origen y destino en móvil; en escritorio, al final de la misma fila. -->
      <label
        class="col-span-2 flex cursor-pointer select-none items-center gap-2 justify-self-start lg:col-span-1 lg:col-start-4 lg:row-start-1 lg:pb-2.5 lg:pl-2"
      >
        <ToggleSwitch v-model="busqueda.idaVuelta" :input-id="`${id}-iv`" />
        <span class="whitespace-nowrap text-sm font-medium">{{
          t("buscador.idaVuelta")
        }}</span>
      </label>

      <slot />
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from "vue";
import { useI18n } from "vue-i18n";
import * as api from "@/api";
import { diaISO, porDepartamento } from "@/modelo";
import type { Estacion } from "@/tipos";
import { useViaje } from "@/viaje";
import SelectorEstacion from "./SelectorEstacion.vue";

const { t, locale } = useI18n();
const id = useId();
const viaje = useViaje();
const busqueda = viaje.busqueda;

const origenes = ref<Estacion[]>([]);
const destinos = ref<Estacion[]>([]);
const cargandoOrigenes = ref(false);
const cargandoDestinos = ref(false);

const gruposOrigen = computed(() =>
  porDepartamento(origenes.value, t("buscador.otros"), locale.value),
);
const gruposDestino = computed(() =>
  porDepartamento(destinos.value, t("buscador.otros"), locale.value),
);

onMounted(async () => {
  // Lo guardado de otra visita que ya pasó se vuelve a elegir.
  const hoy = diaISO(new Date());
  if (busqueda.fecha && busqueda.fecha < hoy) busqueda.fecha = null;
  if (busqueda.regreso && busqueda.regreso < hoy) busqueda.regreso = null;
  cargandoOrigenes.value = true;
  try {
    origenes.value = await api.estaciones();
    viaje.recordarNombres(origenes.value);
    if (busqueda.origen) await cargarDestinos(busqueda.origen);
  } catch {
    origenes.value = [];
  } finally {
    cargandoOrigenes.value = false;
  }
});

async function cargarDestinos(origen: number | null) {
  if (!origen) {
    destinos.value = [];
    return;
  }
  cargandoDestinos.value = true;
  try {
    destinos.value = await api.destinos(origen);
    viaje.recordarNombres(destinos.value);
  } catch {
    destinos.value = [];
  } finally {
    cargandoDestinos.value = false;
  }
}

watch(
  () => busqueda.origen,
  (o) => {
    if (!o) destinos.value = [];
  },
);

/**
 * Desplegar el origen empieza la compra: en móvil pasa a ocupar toda la pantalla (sin
 * encabezado ni portada). Se sube al principio antes de que se dibuje la lista, así queda
 * bajo el campo ya en su nuevo lugar.
 */
function empezar() {
  if (!viaje.enCompra && window.matchMedia("(max-width: 767.98px)").matches)
    window.scrollTo({ top: 0 });
  viaje.empezar();
}

async function cambioOrigen(origen: number | null) {
  await cargarDestinos(origen);
  if (!destinos.value.some((d) => d.id === busqueda.destino))
    busqueda.destino = null;
}

async function invertir() {
  const [o, d] = [busqueda.destino, busqueda.origen];
  busqueda.origen = o;
  await cargarDestinos(o);
  busqueda.destino = destinos.value.some((x) => x.id === d) ? d : null;
}
</script>
