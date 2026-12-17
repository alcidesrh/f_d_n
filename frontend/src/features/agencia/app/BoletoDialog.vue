<!--
  El boleto de una venta, en pantalla (ADR-086). En el teléfono un PDF no se
  abre dentro de la app, así que se muestra lo que lleva: viaje, asientos,
  pasajero y total. Para tenerlo en PDF se envía por correo.
-->
<template>
  <Dialog :visible="visible" modal :header="c ? `Boleto #${c.id}` : 'Boleto'" class="w-[24rem] max-w-[95vw]" @update:visible="emit('update:visible', $event)">
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Skeleton v-else-if="!c" height="12rem" />
    <dl v-else class="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
      <dt class="text-muted-color">Viaje</dt>
      <dd class="m-0 font-medium">{{ c.origen?.nombre ?? '?' }} → {{ c.destino?.nombre ?? '?' }}</dd>
      <dt class="text-muted-color">Sale</dt>
      <dd class="m-0">{{ fecha(c.salida?.salidaOrigen) }} · {{ hora(c.salida?.salidaOrigen) }}</dd>
      <dt class="text-muted-color">Cliente</dt>
      <dd class="m-0">{{ c.cliente?.nombre ?? '—' }}</dd>
      <dt class="text-muted-color">Asientos</dt>
      <dd class="m-0">
        <span v-for="b in c.boletos" :key="b.id" class="block">
          {{ b.asiento }}<template v-if="b.pasajero"> · {{ b.pasajero }}</template><template v-if="b.estado !== 'emitido'"> · {{ b.estado }}</template>
        </span>
      </dd>
      <dt class="text-muted-color">Total</dt>
      <dd class="m-0 font-semibold">{{ c.total.texto }}</dd>
      <dt class="text-muted-color">Vendido</dt>
      <dd class="m-0">{{ fecha(c.creada) }} · {{ hora(c.creada) }}<template v-if="c.vendedor"> · {{ c.vendedor }}</template></dd>
    </dl>
  </Dialog>
</template>

<script setup lang="ts">
import { errorVenta, fetchComprobante } from '@/core/venta/api'
import { fecha, hora } from '@/core/venta/modelo'
import type { Comprobante } from '@/core/venta/types'

const props = defineProps<{ visible: boolean; venta: number | null }>()
const emit = defineEmits<{ 'update:visible': [visible: boolean] }>()

const c = shallowRef<Comprobante | null>(null)
const error = ref('')

watch(
  () => [props.visible, props.venta] as const,
  async ([visible, venta]) => {
    if (!visible || !venta) return
    if (c.value?.id === venta) return
    c.value = null
    error.value = ''
    try {
      c.value = await fetchComprobante(venta)
    } catch (e) {
      error.value = errorVenta(e)?.error ?? 'No se pudo cargar el boleto.'
    }
  },
  { immediate: true },
)
</script>
