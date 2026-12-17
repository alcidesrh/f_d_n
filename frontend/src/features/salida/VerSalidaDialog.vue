<!--
  "Ver" una salida: el croquis del bus con el estado de cada asiento (como en
  taquilla), la ocupación (una barra con la cantidad de cada estado de asiento,
  y su leyenda), los boletos vigentes agrupados por estación, página web y
  agencia (cada grupo se despliega como un acordeón), quién la programó y los
  manifiestos en PDF. Arriba, la fecha con la ruta debajo.
  Contenido angosto: una columna; desde 40rem: croquis a la izquierda.
-->
<template>
  <Dialog :visible="!!salida" modal class="w-[min(60rem,calc(100vw-1rem))]" @update:visible="(v: boolean) => !v && emit('cerrar')">
    <template #header>
      <div class="flex min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1">
        <span class="p-dialog-title">Id: {{ salida?.id ?? '' }}</span>
        <Tag v-if="detalle?.ventaPausada" value="Venta pausada" severity="danger" class="self-center" />
      </div>
    </template>
    <div v-if="error" class="flex flex-col items-start gap-2">
      <Message severity="error" :closable="false">{{ error }}</Message>
      <Button label="Reintentar" size="small" text @click="cargar" />
    </div>
    <Skeleton v-else-if="!detalle" height="22rem" />
    <div v-else class="@container flex flex-col gap-4">
      <header>
        <dl class="!p-3 m-0 grid grid-cols-2 gap-x-4 gap-y-2 text-sm @2xl:grid-cols-[max-content_minmax(0,1fr)_minmax(0,1fr)_max-content]">
          <div class="col-span-2 @2xl:col-span-1"><dt class="text-xs text-muted-color">Salida</dt><dd class="m-0"><span class="block first-letter:uppercase">{{ fechaHora(detalle.salida) }}</span><span class="block">{{ detalle.ruta.nombre }}</span></dd></div>
          <div><dt class="text-xs text-muted-color">Empresa</dt><dd class="m-0">{{ detalle.empresa?.nombre ?? '—' }}</dd></div>
          <div><dt class="text-xs text-muted-color">Bus</dt><dd class="m-0">{{ detalle.bus ? detalle.bus.codigo : 'Sin bus' }}<span v-if="detalle.bus?.gama" class="text-muted-color"> · {{ detalle.bus.gama }}</span></dd></div>
          <div class="col-span-2 @2xl:col-span-1"><dt class="text-xs text-muted-color">Programada por</dt><dd class="m-0">{{ detalle.creadaPor ?? 'Sistema anterior' }}<div v-if="detalle.creadaEn" class="text-xs text-muted-color">{{ fechaCorta(detalle.creadaEn) }}</div></dd></div>
        </dl>
      </header>

      <div class="grid grid-cols-1 items-start gap-4 @2xl:grid-cols-[minmax(0,19rem)_minmax(0,1fr)]">
        <section class="flex min-w-0 flex-col gap-3">
          <div v-if="!detalle.croquis.length" class="text-center text-sm text-muted-color">La salida no tiene bus con croquis.</div>
          <div v-else class="overflow-x-auto">
            <BusMap :elementos="detalle.croquis" :estado="estado" inspeccionable tamano="md" class="justify-center" @ocupado="verOcupado" />
            <AsientoOcupadoPopover ref="detalleAsiento" @anular="(b) => (anular = [b.id])" @reasignar="reasignar" />
          </div>
        </section>

        <section class="flex min-w-0 flex-col gap-4">
          <div v-if="segmentos.length" class="flex flex-col gap-2">
            <span class="text-sm font-medium">Ocupación</span>
            <div class="flex h-3 overflow-hidden rounded-full bg-surface-100" role="img" :aria-label="segmentos.map((s) => `${s.etiqueta}: ${s.n}`).join(', ')">
              <span v-for="s in segmentos" :key="s.estado" :class="`ocupacion--${s.estado}`" :style="{ flexGrow: s.n }" :title="`${s.etiqueta}: ${s.n}`" />
            </div>
            <ul class="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-xs">
              <li v-for="s in segmentos" :key="s.estado" class="flex items-center gap-1.5"><i class="inline-block size-2.5 rounded-sm" :class="`ocupacion--${s.estado}`" />{{ s.etiqueta }} <b class="tabular-nums">{{ s.n }}</b></li>
            </ul>
          </div>

          <BoletosSalidaPanel :boletos="detalle.boletos" />
        </section>
      </div>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <Button v-for="m in MANIFIESTOS" :key="m.tipo" :label="m.etiqueta" severity="secondary" outlined :loading="generando === m.tipo" :disabled="!salida" @click="generar(m.tipo)">
          <template #icon><icon :name="m.icono" class="mr-1" /></template>
        </Button>
        <Button label="Cerrar" @click="emit('cerrar')" />
      </div>
    </template>
  </Dialog>
  <AnularBoletosDialog :visible="anular.length > 0" :ids="anular" @update:visible="(v) => !v && (anular = [])" @listo="cargar" />
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import AnularBoletosDialog from '@/shared/boleto/AnularBoletosDialog.vue'
import AsientoOcupadoPopover from '@/shared/bus-map/AsientoOcupadoPopover.vue'
import BusMap from '@/shared/bus-map/BusMap.vue'
import BoletosSalidaPanel from './BoletosSalidaPanel.vue'
import { fetchDetalle } from '@/core/salida/api'
import type { DetalleSalida, SalidaFila, TipoManifiesto } from '@/core/salida/types'
import type { AsientoCroquis } from '@/core/croquis/types'
import { conteosPorEstado, estadoEnMapa } from '@/core/venta/modelo'
import { abrirManifiesto, MANIFIESTOS } from './manifiesto'

/** La barra de la ocupación: cada estado de asiento, en este orden (los que no tienen asientos no salen). */
const ESTADOS_OCUPACION = [
  { estado: 'ocupado', etiqueta: 'Estación' },
  { estado: 'ocupado-web', etiqueta: 'Página' },
  { estado: 'ocupado-agencia', etiqueta: 'Agencia' },
  { estado: 'reservado', etiqueta: 'Preventa' },
  { estado: 'cortesia', etiqueta: 'Cortesía' },
  { estado: 'voucher', etiqueta: 'Voucher' },
  { estado: 'disponible', etiqueta: 'Disponible' },
] as const

const props = defineProps<{ salida: Pick<SalidaFila, 'id'> | null }>()
const emit = defineEmits<{ cerrar: [] }>()

const router = useRouter()
/** Boletos que se están anulando (desde el detalle del asiento). */
const anular = ref<number[]>([])
/** La reasignación se hace en la pantalla de venta, con la salida y el asiento nuevos. */
function reasignar(boleto: { id: number }) {
  emit('cerrar')
  void router.push({ name: 'venta', query: { reasignar: String(boleto.id) } })
}

const detalleAsiento = ref<InstanceType<typeof AsientoOcupadoPopover> | null>(null)
const verOcupado = (a: AsientoCroquis, e: MouseEvent) => {
  if (props.salida && a.id != null) void detalleAsiento.value?.abrir(e, props.salida.id, a.id)
}
const detalle = ref<DetalleSalida | null>(null)
const error = ref('')
const generando = ref<TipoManifiesto | null>(null)

const estado = computed(() => estadoEnMapa(detalle.value?.ocupados ?? [], []))
const conteos = computed(() => conteosPorEstado(detalle.value?.croquis ?? [], estado.value))
const segmentos = computed(() => ESTADOS_OCUPACION.map((s) => ({ ...s, n: conteos.value[s.estado] ?? 0 })).filter((s) => s.n > 0))

const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

const fechaCorta = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

async function generar(tipo: TipoManifiesto) {
  if (!props.salida) return
  generando.value = tipo
  await abrirManifiesto(props.salida.id, tipo)
  generando.value = null
}

let pedido = 0
async function cargar() {
  const n = ++pedido
  detalle.value = null
  error.value = ''
  if (!props.salida) return
  try {
    const r = await fetchDetalle(props.salida.id)
    if (n === pedido) detalle.value = r
  } catch (e) {
    if (n === pedido) error.value = e instanceof Error ? e.message : String(e)
  }
}
watch(() => props.salida?.id, cargar, { immediate: true })
</script>

<style scoped>
/* Cada estado de asiento, con el color de su asiento en el croquis (`busMap.css`). */
.ocupacion--ocupado {
  background-color: var(--bm-occupied-stroke);
}
.ocupacion--ocupado-web {
  background-color: var(--bm-sold-web-stroke);
}
.ocupacion--ocupado-agencia {
  background-color: var(--bm-sold-agency-stroke);
}
.ocupacion--reservado {
  background-color: var(--bm-reserved);
}
.ocupacion--disponible {
  background-color: var(--bm-seat-a);
}
/* Cortesía y voucher: fondo gris claro con rayas diagonales (azules y rojas). */
.ocupacion--cortesia,
.ocupacion--voucher {
  background-color: var(--p-surface-200);
}
.ocupacion--cortesia {
  background-image: repeating-linear-gradient(-45deg, var(--p-blue-600) 0 2px, transparent 2px 6px);
}
.ocupacion--voucher {
  background-image: repeating-linear-gradient(-45deg, var(--p-red-600) 0 2px, transparent 2px 6px);
}
</style>
