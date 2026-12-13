<!--
  Detalle de la compra (ADR-086), ruta `/agencia/detalle`: los viajes con sus
  asientos y el total, el cliente (buscar, crear o consumidor final) y «Enviar
  boleto a», opcional. El cobro sale del saldo de la agencia.
-->
<template>
  <div v-if="store.tramosElegidos.length" class="mx-auto flex w-full max-w-xl flex-col gap-3">
    <section class="flex flex-col divide-y divide-surface-200 rounded-lg border border-surface-200 bg-surface-0">
      <div v-for="(t, i) in store.tramosElegidos" :key="t.salida.id" class="flex flex-col gap-0.5 p-3">
        <span class="flex items-baseline justify-between gap-2">
          <span class="font-semibold">{{ store.idaYVuelta ? (i === 0 ? 'Ida' : 'Regreso') + ' · ' : '' }}{{ siglasRuta(t.salida.ruta) }}</span>
          <span class="text-sm font-semibold tabular-nums">{{ t.cotizacion?.total.texto ?? '' }}</span>
        </span>
        <span class="text-sm text-muted-color">{{ cuando(t) }}</span>
        <span class="text-sm">Asientos {{ numeros(t).join(', ') }}</span>
      </div>
      <div class="flex items-baseline justify-between gap-2 p-3">
        <span class="font-semibold">Total</span>
        <span class="text-lg font-semibold tabular-nums">{{ store.total?.texto ?? '—' }}</span>
      </div>
    </section>
    <p v-if="store.contexto?.agencia" class="m-0 text-xs text-muted-color">Se descuenta del saldo de la agencia: {{ store.contexto.agencia.saldo.texto }}.</p>

    <div class="flex flex-col gap-1">
      <label for="agencia-cliente" class="text-sm font-medium">Cliente</label>
      <ClienteBuscador v-model="store.cliente" input-id="agencia-cliente" con-comodin />
    </div>

    <div class="flex flex-col gap-1">
      <label for="agencia-correo" class="text-sm font-medium">Enviar boleto a <span class="font-normal text-muted-color">(opcional)</span></label>
      <InputText id="agencia-correo" v-model="store.correo" type="email" inputmode="email" autocomplete="email" placeholder="correo@ejemplo.com" :invalid="!correoValido(store.correo)" />
      <small v-if="!correoValido(store.correo)" class="text-red-500">Revise el correo o déjelo vacío.</small>
      <Button v-else-if="sugerido" text size="small" class="self-start !px-0" :label="`Usar ${sugerido}`" @click="store.correo = sugerido" />
    </div>

    <footer class="barra">
      <Button severity="secondary" outlined label="Atrás" @click="atras" />
      <Button label="Vender" :disabled="!store.listoParaVender" :loading="store.vendiendo" @click="vender">
        <template #icon><icon name="confirmation-number-outline" class="mr-1" color="text-current" /></template>
      </Button>
    </footer>
  </div>
</template>

<script setup lang="ts">
import { correoValido, horaDeSalida, siglasRuta } from '@/core/agencia/appVenta'
import { hora } from '@/core/venta/modelo'
import ClienteBuscador from '@/shared/cliente/ClienteBuscador.vue'
import { useVentaAgenciaStore, type Tramo } from './store'

const store = useVentaAgenciaStore()
const router = useRouter()

/** El correo del cliente, para no escribirlo (no se usa solo). */
const sugerido = computed(() => (store.cliente?.email && !store.cliente.comodin && store.correo.trim() === '' ? store.cliente.email : ''))

const cuando = (t: Tramo) =>
  `${new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Guatemala' }).format(new Date(horaDeSalida(t.salida)))} · ${hora(horaDeSalida(t.salida))}`

/** Números de asiento (lo que ve el pasajero), no ids. */
function numeros(t: Tramo): (number | string)[] {
  const porId = new Map((t.detalle?.croquis ?? []).flatMap((e) => (e.tipo === 'asiento' && e.id != null ? [[e.id, e.numero] as const] : [])))
  return t.seleccion.map((id) => porId.get(id) ?? id)
}

function atras() {
  void router.push({ name: 'agencia-asientos', query: { tramo: store.idaYVuelta ? 'regreso' : 'ida' } })
}

async function vender() {
  const r = await store.vender()
  if (r) void router.push({ name: 'agencia-resultado' })
}

onMounted(() => {
  if (!store.tramosElegidos.length) {
    void router.replace({ name: 'agencia' })
    return
  }
  void store.cargarContexto()
})
</script>

<style scoped>
.barra {
  position: sticky;
  bottom: 0;
  display: flex;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.5rem 0;
  background: var(--p-surface-50);
}
</style>
