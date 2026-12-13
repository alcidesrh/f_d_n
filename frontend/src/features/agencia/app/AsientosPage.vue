<!--
  Croquis de la salida elegida (ADR-086), ruta `/agencia/asientos?tramo=ida|regreso`.
  Se tocan los asientos libres; en el regreso, tantos como en la ida. Abajo,
  cuántos y cuánto, con «Atrás» y «Siguiente».
-->
<template>
  <div v-if="tramo" class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <header class="flex items-baseline justify-between gap-2">
      <span class="text-lg font-semibold">{{ siglasRuta(tramo.salida.ruta) }}</span>
      <span class="text-sm text-muted-color">{{ tipo === 'regreso' ? 'Regreso · ' : '' }}{{ dia(horaDeSalida(tramo.salida)) }} · {{ hora(horaDeSalida(tramo.salida)) }}</span>
    </header>
    <Message v-if="tipo === 'regreso'" severity="info" :closable="false" class="!text-sm">Elija {{ store.maximo('regreso') }} {{ store.maximo('regreso') === 1 ? 'asiento' : 'asientos' }}, como en la ida.</Message>

    <Skeleton v-if="!tramo.detalle" height="24rem" />
    <BusMap v-else :elementos="tramo.detalle.croquis" :estado="estado" interactivo tamano="md" class="justify-center" @asiento="(a) => a.id != null && store.alternarAsiento(tipo, a.id)" />
    <Message v-if="tramo.errorCotizacion" severity="error" :closable="false" class="!text-sm">{{ tramo.errorCotizacion }}</Message>

    <footer class="barra">
      <span class="text-sm">
        <strong>{{ tramo.seleccion.length }}</strong> {{ tramo.seleccion.length === 1 ? 'asiento' : 'asientos' }}
        <template v-if="tramo.cotizacion"> · <strong>{{ tramo.cotizacion.total.texto }}</strong></template>
      </span>
      <div class="flex gap-2">
        <Button severity="secondary" outlined label="Atrás" @click="atras" />
        <Button label="Siguiente" :disabled="!puedeSeguir" @click="siguiente" />
      </div>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { horaDeSalida, siglasRuta } from '@/core/agencia/appVenta'
import { hora } from '@/core/venta/modelo'
import BusMap from '@/shared/bus-map/BusMap.vue'
import { useVentaAgenciaStore, type TipoTramo } from './store'

const store = useVentaAgenciaStore()
const route = useRoute()
const router = useRouter()

const tipo = computed<TipoTramo>(() => (route.query.tramo === 'regreso' ? 'regreso' : 'ida'))
const tramo = computed(() => store.tramos[tipo.value])
const estado = computed(() => store.estadoAsiento(tipo.value))

const puedeSeguir = computed(() => {
  const t = tramo.value
  if (!t || !t.seleccion.length || !t.cotizacion || t.errorCotizacion) return false
  return tipo.value === 'ida' || t.seleccion.length === store.maximo('regreso')
})

const dia = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'America/Guatemala' }).format(new Date(iso))

function atras() {
  void router.push(tipo.value === 'regreso' ? { name: 'agencia-regreso' } : { name: 'agencia' })
}

function siguiente() {
  if (tipo.value === 'ida' && store.idaYVuelta) void router.push({ name: 'agencia-regreso' })
  else void router.push({ name: 'agencia-detalle' })
}

onMounted(() => {
  if (!tramo.value) {
    void router.replace({ name: 'agencia' })
    return
  }
  // Al volver a esta pantalla los asientos pudieron venderse en otro lado.
  void store.refrescarOcupacion(tipo.value).catch(() => undefined)
})
</script>

<style scoped>
.barra {
  position: sticky;
  bottom: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0;
  background: var(--p-surface-50);
}
</style>
