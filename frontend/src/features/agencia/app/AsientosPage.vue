<!--
  Croquis de la salida elegida (ADR-086), ruta `/agencia/asientos?tramo=ida|regreso`.
  Solo el croquis (la salida ya se eligió en la pantalla anterior): se tocan los
  asientos libres; en el regreso, tantos como en la ida. Abajo, pegada a las
  pestañas, cuántos y cuánto, con «Atrás» y «Siguiente».
-->
<template>
  <div v-if="tramo" class="mx-auto flex w-full max-w-xl flex-col gap-3">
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
  /* El contenedor que hace scroll (el <main> del diseño) tiene 0.75rem de relleno: sin el negativo, la barra
     se pegaría a esa distancia de las pestañas y el croquis se vería por la rendija. */
  position: sticky;
  bottom: -0.75rem;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  margin: 0 -0.75rem -0.75rem;
  padding: 0.5rem 0.75rem;
  border-top: 1px solid var(--p-content-border-color);
  background: var(--p-surface-50);
}
</style>
