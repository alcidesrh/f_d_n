<!--
  Calendario del piloto (ADR-085), ruta `/piloto/salidas`: el mes con los días
  en que tiene salidas marcados y, debajo, las del día elegido (de piloto o
  copiloto del bus asignado). Se piden por mes a `/api/piloto/salidas`.
-->
<template>
  <div class="mx-auto flex w-full max-w-2xl flex-col gap-3">
    <DatePicker v-model="elegido" inline class="w-full" :pt="{ panel: { class: 'w-full' } }" @month-change="cambiarMes" @year-change="cambiarMes">
      <template #date="{ date }">
        <span class="relative inline-flex size-full items-center justify-center">
          {{ date.day }}
          <span v-if="conSalidas(date)" class="absolute bottom-0.5 size-1.5 rounded-full bg-primary" />
        </span>
      </template>
    </DatePicker>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Skeleton v-else-if="cargando" height="4rem" />
    <template v-else>
      <h2 class="m-0 text-base font-semibold">{{ titulo }}</h2>
      <p v-if="!delDia.length" class="m-0 py-4 text-center text-sm text-muted-color">No tiene salidas este día.</p>
      <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
        <li v-for="s in delDia" :key="s.id" class="flex items-center gap-3 rounded-lg border border-surface-200 bg-surface-0 p-3" :class="{ 'opacity-60': s.estado === 'cancelada' }">
          <span class="w-20 shrink-0 text-sm font-semibold">{{ horaGuatemala(s.fecha) }}</span>
          <span class="flex min-w-0 flex-1 flex-col">
            <span class="truncate text-sm" :class="{ 'line-through': s.estado === 'cancelada' }">{{ s.origen ?? '?' }} → {{ s.destino ?? '?' }}</span>
            <span class="text-xs text-muted-color">Bus {{ s.bus ?? '?' }}<template v-if="s.copiloto"> · de copiloto</template> · {{ ESTADOS[s.estado] }}</span>
          </span>
        </li>
      </ul>
    </template>
  </div>
</template>

<script setup lang="ts">
import { fetchSalidasPiloto } from '@/core/piloto/api'
import { aDia, ESTADOS, horaGuatemala, porDia, rangoDelMes } from '@/core/piloto/calendario'
import type { SalidaPiloto } from '@/core/piloto/tipos'

const elegido = ref<Date>(new Date())
const mes = ref({ anio: elegido.value.getFullYear(), mes: elegido.value.getMonth() })
const salidas = ref<SalidaPiloto[]>([])
const cargando = ref(false)
const error = ref<string | null>(null)

const dias = computed(() => porDia(salidas.value))
const delDia = computed(() => dias.value.get(aDia(elegido.value)) ?? [])
const titulo = computed(() => new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long' }).format(elegido.value))

/** `date` del slot de PrimeVue: mes desde 0. */
const conSalidas = (d: { day: number; month: number; year: number }) => dias.value.has(aDia(new Date(d.year, d.month, d.day)))

function cambiarMes(e: { month: number; year: number }) {
  mes.value = { anio: e.year, mes: e.month - 1 }
}

let pedido = 0
async function cargar(silent = false) {
  const n = ++pedido
  const { desde, hasta } = rangoDelMes(mes.value.anio, mes.value.mes)
  if (!silent) cargando.value = true
  try {
    const r = await fetchSalidasPiloto(desde, hasta, silent)
    if (n === pedido) {
      salidas.value = r.salidas
      error.value = null
    }
  } catch (e) {
    if (n === pedido && !silent) error.value = e instanceof Error ? e.message : 'No se pudieron cargar sus salidas.'
  } finally {
    if (n === pedido) cargando.value = false
  }
}

watch(mes, () => void cargar(), { deep: true, immediate: true })
watch(elegido, (d) => {
  if (d && (d.getFullYear() !== mes.value.anio || d.getMonth() !== mes.value.mes)) mes.value = { anio: d.getFullYear(), mes: d.getMonth() }
})

/** Lo asignado cambia sin avisar a esta pantalla: se vuelve a pedir cada 5 minutos y al volver a la app. */
const intervalo = window.setInterval(() => void cargar(true), 5 * 60_000)
const alVolver = () => document.visibilityState === 'visible' && void cargar(true)
document.addEventListener('visibilitychange', alVolver)
onBeforeUnmount(() => {
  window.clearInterval(intervalo)
  document.removeEventListener('visibilitychange', alVolver)
})
</script>
