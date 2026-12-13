<!--
  Salida de regreso (ADR-086), ruta `/agencia/regreso`: el viaje inverso al de
  la ida, en el día que se elija (por defecto, el de la ida).
-->
<template>
  <div v-if="ida" class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <header class="flex items-baseline justify-between gap-2">
      <span class="text-lg font-semibold">Regreso · {{ siglasRuta({ origen: ida.salida.ruta.destino, destino: ida.salida.ruta.origen }) }}</span>
    </header>
    <DatePicker v-model="store.fechaRegreso" date-format="D d/mm" :min-date="minimo" show-icon icon-display="input" class="w-full" aria-label="Día del regreso" @update:model-value="store.cargarRegresos()" />
    <ListaSalidas :salidas="store.regresos" :cargando="store.cargandoRegreso" :elegida="store.tramos.regreso?.salida.id ?? null" vacio="No hay salidas de regreso este día." @elegir="elegir" />
    <Button severity="secondary" outlined label="Atrás" class="self-start" @click="router.push({ name: 'agencia-asientos', query: { tramo: 'ida' } })" />
  </div>
</template>

<script setup lang="ts">
import { horaDeSalida, siglasRuta } from '@/core/agencia/appVenta'
import type { SalidaResumen } from '@/core/venta/types'
import ListaSalidas from './ListaSalidas.vue'
import { useVentaAgenciaStore } from './store'

const store = useVentaAgenciaStore()
const router = useRouter()
const ida = computed(() => store.tramos.ida)

/** No se regresa antes del día de la ida. */
const minimo = computed(() => {
  const d = ida.value ? new Date(horaDeSalida(ida.value.salida)) : new Date()
  d.setHours(0, 0, 0, 0)
  return d
})

function elegir(s: SalidaResumen) {
  void store.elegirSalida('regreso', s)
  void router.push({ name: 'agencia-asientos', query: { tramo: 'regreso' } })
}

onMounted(() => {
  if (!ida.value) {
    void router.replace({ name: 'agencia' })
    return
  }
  if (store.fechaRegreso < minimo.value) store.fechaRegreso = new Date(minimo.value)
  void store.cargarRegresos()
})
</script>
