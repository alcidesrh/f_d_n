<!--
  Origen, destino (agrupados por departamento), ida y vuelta y fechas. Edita
  `useViaje().busqueda`; la página busca al cambiar cualquier campo.
-->
<template>
  <form class="flex flex-col gap-3" @submit.prevent>
    <div class="grid grid-cols-[1fr_auto] items-end gap-x-2 gap-y-3 lg:grid-cols-[1fr_auto_1fr]">
      <label class="col-start-1 flex min-w-0 flex-col gap-1.5">
        <span class="text-sm font-medium">{{ t('buscador.origen') }}</span>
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
      </Button>

      <label class="col-start-1 flex min-w-0 flex-col gap-1.5 lg:col-start-3 lg:row-start-1">
        <span class="text-sm font-medium">{{ t('buscador.destino') }}</span>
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
    </div>

    <!-- Mismas columnas que origen ⇄ destino: la ida bajo el origen, el interruptor bajo ⇄ y el regreso bajo el destino. -->
    <div class="grid grid-cols-[1fr_auto] items-end gap-x-2 gap-y-3 lg:grid-cols-[1fr_auto_1fr]">
      <label class="col-start-1 flex min-w-0 flex-col gap-1.5">
        <span class="text-sm font-medium">{{ t('buscador.fechaIda') }}</span>
        <DatePicker
          v-model="fechaIda"
          :min-date="hoy"
          :max-date="limite"
          :manual-input="false"
          :placeholder="t('buscador.fechaPlaceholder')"
          show-icon
          icon-display="input"
          :input-id="`${id}-ida`"
          fluid
          :pt="{ pcInputText: { root: { class: '!bg-white' } } }"
        />
      </label>
      <label class="col-start-2 row-start-1 flex cursor-pointer select-none items-center gap-2 pb-2.5">
        <ToggleSwitch v-model="busqueda.idaVuelta" :input-id="`${id}-iv`" />
        <span class="whitespace-nowrap text-sm font-medium">{{ t('buscador.idaVuelta') }}</span>
      </label>
      <label v-if="busqueda.idaVuelta" class="col-span-2 flex min-w-0 flex-col gap-1.5 lg:col-span-1 lg:col-start-3 lg:row-start-1">
        <span class="text-sm font-medium">{{ t('buscador.fechaRegreso') }}</span>
        <DatePicker
          v-model="fechaRegreso"
          :min-date="fechaIda ?? hoy"
          :max-date="limite"
          :manual-input="false"
          :placeholder="t('buscador.fechaPlaceholder')"
          show-icon
          icon-display="input"
          :input-id="`${id}-regreso`"
          fluid
          :pt="{ pcInputText: { root: { class: '!bg-white' } } }"
        />
      </label>
    </div>
  </form>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, useId, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import * as api from '@/api'
import { desdeISO, diaISO, porDepartamento } from '@/modelo'
import type { Estacion } from '@/tipos'
import { useViaje } from '@/viaje'
import SelectorEstacion from './SelectorEstacion.vue'

const { t, locale } = useI18n()
const id = useId()
const viaje = useViaje()
const busqueda = viaje.busqueda

const hoy = new Date(new Date().setHours(0, 0, 0, 0))
/** La venta en línea se abre con este margen (no hay salidas programadas más lejos). */
const limite = new Date(new Date(hoy).setDate(hoy.getDate() + 120))

const origenes = ref<Estacion[]>([])
const destinos = ref<Estacion[]>([])
const cargandoOrigenes = ref(false)
const cargandoDestinos = ref(false)

const gruposOrigen = computed(() => porDepartamento(origenes.value, t('buscador.otros'), locale.value))
const gruposDestino = computed(() => porDepartamento(destinos.value, t('buscador.otros'), locale.value))

const fechaIda = computed<Date | null>({
  get: () => (busqueda.fecha ? desdeISO(busqueda.fecha) : null),
  set: (d) => {
    busqueda.fecha = d ? diaISO(d) : null
    if (busqueda.regreso && busqueda.fecha && busqueda.regreso < busqueda.fecha) busqueda.regreso = null
  },
})
const fechaRegreso = computed<Date | null>({
  get: () => (busqueda.regreso ? desdeISO(busqueda.regreso) : null),
  set: (d) => (busqueda.regreso = d ? diaISO(d) : null),
})

onMounted(async () => {
  if (!busqueda.fecha) busqueda.fecha = diaISO(hoy)
  cargandoOrigenes.value = true
  try {
    origenes.value = await api.estaciones()
    viaje.recordarNombres(origenes.value)
    if (busqueda.origen) await cargarDestinos(busqueda.origen)
  } catch {
    origenes.value = []
  } finally {
    cargandoOrigenes.value = false
  }
})

async function cargarDestinos(origen: number | null) {
  if (!origen) {
    destinos.value = []
    return
  }
  cargandoDestinos.value = true
  try {
    destinos.value = await api.destinos(origen)
    viaje.recordarNombres(destinos.value)
  } catch {
    destinos.value = []
  } finally {
    cargandoDestinos.value = false
  }
}

watch(
  () => busqueda.origen,
  (o) => {
    if (!o) destinos.value = []
  },
)

/**
 * Desplegar el origen empieza la compra: en móvil pasa a ocupar toda la pantalla (sin
 * encabezado ni portada). Se sube al principio antes de que se dibuje la lista, así queda
 * bajo el campo ya en su nuevo lugar.
 */
function empezar() {
  if (!viaje.enCompra && window.matchMedia('(max-width: 767.98px)').matches) window.scrollTo({ top: 0 })
  viaje.empezar()
}

async function cambioOrigen(origen: number | null) {
  await cargarDestinos(origen)
  if (!destinos.value.some((d) => d.id === busqueda.destino)) busqueda.destino = null
}

async function invertir() {
  const [o, d] = [busqueda.destino, busqueda.origen]
  busqueda.origen = o
  await cargarDestinos(o)
  busqueda.destino = destinos.value.some((x) => x.id === d) ? d : null
}
</script>
