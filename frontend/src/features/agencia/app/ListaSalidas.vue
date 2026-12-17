<!--
  Salidas del día en la app de agencias (ADR-086): una fila por salida con solo
  lo que sirve para elegir: hora, ruta con los nombres de las estaciones, asientos libres y precio
  desde. Sin bus, empresa ni estado interno. Las que no se pueden vender
  (salió, llena, sin tarifa) se ven apagadas y no se eligen.
-->
<template>
  <div class="flex flex-col gap-2">
    <template v-if="cargando && !salidas.length">
      <Skeleton v-for="i in 4" :key="i" height="3.5rem" />
    </template>
    <p v-else-if="!salidas.length" class="m-0 py-8 text-center text-sm text-muted-color">{{ vacio }}</p>
    <ul v-else class="m-0 flex list-none flex-col gap-2 p-0">
      <li v-for="s in salidas" :key="s.id">
        <button
          type="button"
          class="salida-fila"
          :class="{ apagada: estado(s) !== 'disponible', elegida: s.id === elegida }"
          :disabled="estado(s) !== 'disponible'"
          @click="emit('elegir', s)"
        >
          <span class="text-sm font-semibold tabular-nums">{{ hora(horaDeSalida(s)) }}</span>
          <span class="flex min-w-0 flex-col items-start">
            <span class="w-full truncate text-sm font-medium">{{ nombreRuta(s.ruta) }}</span>
            <span class="text-xs text-muted-color">{{ detalle(s) }}</span>
          </span>
          <span class="text-right text-sm font-semibold tabular-nums">{{ precioDesde(s)?.texto ?? '' }}</span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { estadoFila, horaDeSalida, libres, nombreRuta, precioDesde, type EstadoFila } from '@/core/agencia/appVenta'
import { hora } from '@/core/venta/modelo'
import type { SalidaResumen } from '@/core/venta/types'

withDefaults(defineProps<{ salidas: SalidaResumen[]; cargando?: boolean; elegida?: number | null; vacio?: string }>(), {
  cargando: false,
  elegida: null,
  vacio: 'No hay salidas para este día.',
})
const emit = defineEmits<{ elegir: [salida: SalidaResumen] }>()

const ahora = ref(Date.now())
const reloj = setInterval(() => (ahora.value = Date.now()), 60_000)
onBeforeUnmount(() => clearInterval(reloj))

const estado = (s: SalidaResumen): EstadoFila => estadoFila(s, ahora.value)

const TEXTOS: Record<Exclude<EstadoFila, 'disponible'>, string> = { salio: 'Ya salió', llena: 'Llena', 'sin-tarifa': 'Sin tarifa' }

function detalle(s: SalidaResumen): string {
  const e = estado(s)
  if (e !== 'disponible') return TEXTOS[e]
  const n = libres(s)
  return n === null ? '' : n === 1 ? '1 libre' : `${n} libres`
}
</script>

<style scoped>
.salida-fila {
  display: grid;
  grid-template-columns: 4.75rem minmax(0, 1fr) auto;
  align-items: center;
  gap: 0.5rem;
  width: 100%;
  min-height: 3.5rem;
  padding: 0.5rem 0.75rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.75rem;
  background: var(--p-content-background);
  color: inherit;
  text-align: left;
  font: inherit;
}
.salida-fila:not(:disabled):active {
  background: var(--p-content-hover-background);
}
.salida-fila.elegida {
  border-color: var(--p-primary-color);
  box-shadow: 0 0 0 1px var(--p-primary-color);
}
.salida-fila.apagada {
  opacity: 0.5;
}
</style>
