<!--
  Inicio de la app de agencias (ADR-086), ruta `/agencia`: día, ruta e «ida y
  vuelta» arriba y, debajo, las salidas que cumplen. Tocar una abre su croquis.
  La primera vez, sin rutas elegidas, lleva a elegirlas.
-->
<template>
  <div class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <div class="filtros">
      <DatePicker v-model="store.fecha" date-format="D d/mm" :min-date="hoy" show-icon icon-display="input" input-class="w-full" class="w-full" aria-label="Día" @update:model-value="store.cargarSalidas()" />
      <Select v-model="store.rutaId" :options="opcionesRuta" option-label="label" option-value="value" class="w-full" aria-label="Ruta" />
      <label class="flex items-center justify-between gap-2 rounded-lg border border-surface-200 bg-surface-0 px-3 py-2">
        <span class="text-sm font-medium">Ida y vuelta</span>
        <ToggleSwitch v-model="store.idaYVuelta" />
      </label>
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
  ...store.opcionesRuta.map((r) => ({ label: `${r.siglas} · ${r.nombre}`, value: r.id })),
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
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
}
.filtros > label {
  grid-column: 1 / -1;
}
</style>
