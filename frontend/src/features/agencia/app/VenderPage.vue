<!--
  Inicio de la app de agencias (ADR-086), ruta `/agencia`: día, ruta e «ida y
  vuelta» arriba y, debajo, las salidas que cumplen. Tocar una abre su croquis.
  La primera vez, sin rutas elegidas, lleva a elegirlas.
-->
<template>
  <div class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <div class="filtros">
      <DatePicker v-model="store.fecha" date-format="D d/mm" :min-date="hoy" show-icon icon-display="input" input-class="w-full" class="w-full min-w-0" aria-label="Día" @update:model-value="store.cargarSalidas()" />
      <label class="flex items-center gap-2 whitespace-nowrap rounded-lg border border-surface-200 bg-surface-0 px-3 py-2">
        <ToggleSwitch v-model="store.idaYVuelta" />
        <span class="text-sm font-medium">Ida y vuelta</span>
      </label>
      <Select v-model="store.rutaId" :options="opcionesRuta" option-label="label" option-value="value" class="ruta w-full min-w-0" label-class="truncate" aria-label="Ruta" />
    </div>

    <Message v-if="store.error" severity="error" :closable="false">{{ store.error }}</Message>
    <ListaSalidas :salidas="store.visibles" :cargando="store.cargando" @elegir="elegir" />

    <Button text size="small" class="self-center" label="Mis rutas" @click="router.push({ name: 'agencia-rutas' })">
      <template #icon><icon name="tune" class="mr-1" /></template>
    </Button>
  </div>
</template>

<script setup lang="ts">
import type { SalidaResumen } from '@/core/venta/types'
import ListaSalidas from './ListaSalidas.vue'
import { useVentaAgenciaStore } from './store'

const store = useVentaAgenciaStore()
const router = useRouter()

const hoy = new Date()
hoy.setHours(0, 0, 0, 0)

const opcionesRuta = computed(() => [
  { label: 'Todas mis rutas', value: null },
  ...store.opcionesRuta.map((r) => ({ label: r.nombre, value: r.id })),
])

function elegir(s: SalidaResumen) {
  void store.elegirSalida('ida', s)
  void router.push({ name: 'agencia-asientos', query: { tramo: 'ida' } })
}

onMounted(async () => {
  // Una venta ya terminada no se arrastra a la siguiente.
  if (store.resultado && !store.resultado.error) store.nuevaVenta()
  if (!store.rutas) await store.cargarRutas()
  if (store.primeraVez) {
    await router.replace({ name: 'agencia-rutas' })
    return
  }
  if (store.fecha < hoy) store.fecha = new Date()
  await store.cargarSalidas()
})
</script>

<style scoped>
.filtros {
  display: grid;
  /* minmax(0, …): un nombre de ruta largo no ensancha la columna ni empuja lo demás fuera de la pantalla. */
  grid-template-columns: minmax(0, 1fr) auto;
  gap: 0.5rem;
}
.filtros > .ruta {
  grid-column: 1 / -1;
}
</style>
