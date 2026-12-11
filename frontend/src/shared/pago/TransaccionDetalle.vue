<!--
  Detalle de una transacción con tarjeta (ADR-075): lo que dice la pasarela
  (pasos, 3-D Secure, riesgo, relacionadas), la compra del sistema que la
  hizo, sus devoluciones y, con `pago.reembolsar`, el formulario para
  devolver hasta el tope que calcula el backend y la marca «no salió» de una
  devolución sin respuesta. Una relacionada se abre en el mismo lugar
  (`abrir`).
-->
<template>
  <div class="flex flex-col gap-4 text-sm">
    <Skeleton v-if="cargando && !detalle" height="12rem" />
    <Message v-else-if="error" severity="error" :closable="false">{{ error }}</Message>
    <template v-else-if="detalle">
      <Message v-if="detalle.simulada" severity="secondary" size="small" :closable="false">Pasarela simulada: estos datos salen del sistema, no de Cybersource.</Message>

      <template v-if="t">
        <div class="flex flex-wrap items-center gap-2">
          <Tag :value="etiquetaEstado(t.estado).etiqueta" :severity="etiquetaEstado(t.estado).severidad" />
          <span class="text-lg font-bold tabular-nums">{{ t.monto?.texto ?? '—' }}</span>
          <span v-if="t.fecha" class="text-muted-color">{{ fechaHora(t.fecha) }}</span>
        </div>
        <dl class="m-0 grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
          <div><dt class="text-muted-color">Id de la transacción</dt><dd class="m-0 break-all font-mono text-xs">{{ t.id }}</dd></div>
          <div><dt class="text-muted-color">Referencia</dt><dd class="m-0 break-all font-mono text-xs">{{ t.referencia || '—' }}</dd></div>
          <div><dt class="text-muted-color">Tarjeta</dt><dd class="m-0">{{ t.tarjeta.marca ?? '—' }}<template v-if="t.tarjeta.ultimos4"> ···· {{ t.tarjeta.ultimos4 }}</template></dd></div>
          <div><dt class="text-muted-color">Autorización</dt><dd class="m-0 font-mono">{{ t.autorizacion || '—' }}</dd></div>
          <div><dt class="text-muted-color">3-D Secure</dt><dd class="m-0">{{ t.autenticacion ? AUTENTICACION[t.autenticacion] : '—' }}<span v-if="t.eci" class="text-muted-color"> (ECI {{ t.eci }})</span></dd></div>
          <div><dt class="text-muted-color">Análisis de riesgo</dt><dd class="m-0">{{ t.riesgo?.decision ?? '—' }}<span v-if="t.riesgo?.puntaje" class="text-muted-color"> · puntaje {{ t.riesgo.puntaje }}</span></dd></div>
        </dl>

        <section v-if="t.aplicaciones.length">
          <h3 class="m-0 mb-1.5 text-sm font-semibold">Pasos</h3>
          <ul class="m-0 flex list-none flex-col gap-1 p-0">
            <li v-for="(a, i) in t.aplicaciones" :key="i" class="flex flex-wrap items-baseline gap-2">
              <icon :name="a.exito ? 'check-circle-outline' : 'cancel-outline'" :class="a.exito ? 'text-green-600' : 'text-red-600'" />
              <span>{{ a.nombre }}</span>
              <span v-if="a.motivo" class="text-xs text-muted-color">{{ a.motivo }}</span>
            </li>
          </ul>
        </section>

        <section v-if="t.relacionadas.length">
          <h3 class="m-0 mb-1.5 text-sm font-semibold">Relacionadas</h3>
          <ul class="m-0 flex list-none flex-col gap-1 p-0">
            <li v-for="r in t.relacionadas" :key="r.id">
              <button type="button" class="relacionada" @click="emit('abrir', r.id)">
                <Tag :value="etiquetaEstado(r.estado).etiqueta" :severity="etiquetaEstado(r.estado).severidad" class="!text-xs" />
                <span class="tabular-nums">{{ r.monto?.texto ?? '' }}</span>
                <span class="text-xs text-muted-color">{{ r.fecha ? fechaHora(r.fecha) : '' }}</span>
                <span class="ml-auto font-mono text-xs text-muted-color">{{ r.id }}</span>
              </button>
            </li>
          </ul>
        </section>
      </template>
      <Message v-else severity="info" :closable="false">
        Todavía no está disponible en Cybersource: el detalle tarda unos minutos en aparecer.
        <Button label="Volver a consultar" size="small" text :loading="cargando" @click="cargar" />
      </Message>

      <section class="rounded-lg border border-surface-200 p-3">
        <h3 class="m-0 mb-2 text-sm font-semibold">En el sistema</h3>
        <p v-if="detalle.devolucion" class="m-0">
          {{ detalle.devolucion.tipo === 'anulacion' ? 'Anulación' : 'Reembolso' }} pedido desde el sistema por {{ detalle.devolucion.usuario?.nombre ?? 'el sistema' }} el {{ fechaHora(detalle.devolucion.creado) }}<template v-if="detalle.devolucion.compra">, de la compra #{{ detalle.devolucion.compra }}</template>: {{ detalle.devolucion.motivo }}
          <button type="button" class="enlace" @click="emit('abrir', detalle.devolucion.transaccion)">Ver el cobro</button>
        </p>
        <p v-else-if="!detalle.compra && t && DEVOLUCIONES.includes(t.estado)" class="m-0 text-muted-color">Es una devolución que no se pidió desde el sistema (por ejemplo, desde el Business Center).</p>
        <p v-else-if="!detalle.compra" class="m-0 text-muted-color">Esta transacción no es de una compra del sistema. Si hay que devolverla, se hace en el Business Center.</p>
        <template v-else>
          <dl class="m-0 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2">
            <div><dt class="text-muted-color">{{ detalle.compra.tipo === 'compra' ? 'Compra' : 'Modificación de la compra' }}</dt><dd class="m-0">#{{ detalle.compra.id ?? '—' }}<template v-if="detalle.compra.modificacion"> · modificación #{{ detalle.compra.modificacion }}</template></dd></div>
            <div><dt class="text-muted-color">Estado del cobro</dt><dd class="m-0"><Tag :value="etiquetaPago(detalle.compra.estado).etiqueta" :severity="etiquetaPago(detalle.compra.estado).severidad" class="!text-xs" /></dd></div>
            <div><dt class="text-muted-color">Comprador</dt><dd class="m-0">{{ detalle.compra.comprador ?? '—' }}</dd></div>
            <div><dt class="text-muted-color">Correo</dt><dd class="m-0 break-all">{{ detalle.compra.correo ?? '—' }}</dd></div>
            <div v-for="v in detalle.compra.ventas" :key="v.id" class="sm:col-span-2">
              <dt class="text-muted-color">Venta {{ v.codigo }}</dt>
              <dd class="m-0">{{ v.boletos }} boleto(s) · {{ v.total.texto }}<span v-if="v.anulados" class="text-red-600"> · {{ v.anulados }} anulado(s)</span></dd>
            </div>
          </dl>
          <p v-if="detalle.compra.mensaje" class="m-0 mt-2 text-xs text-muted-color">{{ detalle.compra.mensaje }}</p>
        </template>
      </section>

      <section v-if="detalle.reembolsos.length">
        <h3 class="m-0 mb-1.5 text-sm font-semibold">Devoluciones</h3>
        <ul class="m-0 flex list-none flex-col gap-2 p-0">
          <li v-for="r in detalle.reembolsos" :key="r.id" class="rounded-lg border border-surface-200 p-2">
            <div class="flex flex-wrap items-center gap-2">
              <Tag :value="ESTADOS_REEMBOLSO[r.estado].etiqueta" :severity="ESTADOS_REEMBOLSO[r.estado].severidad" class="!text-xs" />
              <span class="font-medium">{{ r.tipo === 'anulacion' ? 'Anulación' : 'Reembolso' }} de {{ r.monto.texto }}</span>
              <span class="text-xs text-muted-color">{{ fechaHora(r.creado) }} · {{ r.usuario?.nombre ?? 'Sistema' }}</span>
            </div>
            <div class="mt-1 text-xs">{{ r.motivo }}</div>
            <div v-if="r.resuelto" class="mt-0.5 text-xs">{{ resolucion(r) }} <span class="text-muted-color">· {{ fechaHora(r.resuelto.fecha) }}</span></div>
            <div v-else-if="r.mensaje" class="mt-0.5 text-xs text-muted-color">{{ r.mensaje }}</div>
            <div v-if="r.referencia" class="mt-0.5 font-mono text-xs text-muted-color">{{ r.referencia }}</div>
            <div v-if="r.estado === 'incierto'" class="incierta mt-2 flex flex-col gap-2 rounded-md p-2 text-xs">
              <p class="m-0">No se sabe si el dinero salió; mientras tanto el monto sigue apartado. Si la anulación o el reembolso aparece entre las relacionadas, queda aprobada sola al abrir este detalle.</p>
              <div v-if="marcando === r.id" class="flex flex-col gap-2 sm:flex-row sm:items-end">
                <label class="flex flex-1 flex-col gap-1">
                  <span class="font-medium">Por qué no salió</span>
                  <InputText v-model="motivoNoSalio" maxlength="300" placeholder="P. ej. no aparece en el Business Center" size="small" :disabled="enviando" fluid />
                </label>
                <div class="flex justify-end gap-2">
                  <Button label="Cancelar" severity="secondary" text size="small" :disabled="enviando" @click="marcando = null" />
                  <Button label="Marcar como no salió" severity="warn" size="small" :loading="enviando" :disabled="motivoNoSalio.trim().length < 5" @click="confirmarNoSalio(r)" />
                </div>
              </div>
              <div v-else class="flex flex-wrap items-center gap-2">
                <Button label="Volver a consultar" size="small" text :loading="cargando" @click="cargar" />
                <template v-if="detalle.tope">
                  <Button v-if="marcableNoSalio(r, ahora)" label="No salió" severity="warn" outlined size="small" @click="abrirNoSalio(r)" />
                  <span v-else-if="r.noSalioDesde" class="text-muted-color">Si no aparece, desde las {{ hora(r.noSalioDesde) }} podrá marcarla como «no salió».</span>
                </template>
              </div>
            </div>
          </li>
        </ul>
      </section>

      <section v-if="detalle.tope" class="flex flex-col gap-2">
        <h3 class="m-0 text-sm font-semibold">Devolver</h3>
        <Message :severity="topeCentavos > 0 ? 'info' : 'secondary'" size="small" :closable="false">
          <template v-if="topeCentavos > 0">Puede devolver hasta <strong>{{ detalle.tope.monto.texto }}</strong>. </template>{{ detalle.tope.motivo }}
        </Message>
        <template v-if="topeCentavos > 0">
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <label class="flex flex-col gap-1">
              <span class="text-xs font-medium">Monto (Q)</span>
              <InputNumber v-model="monto" :min="0" :max-fraction-digits="2" :min-fraction-digits="2" :disabled="enviando" fluid />
            </label>
            <label class="flex flex-col gap-1">
              <span class="text-xs font-medium">Motivo</span>
              <InputText v-model="motivo" maxlength="300" placeholder="P. ej. boletos anulados a pedido del cliente" :disabled="enviando" fluid />
            </label>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-2">
            <span v-if="problema" class="text-xs text-muted-color">{{ problema }}</span>
            <Button :label="monto ? `Devolver Q ${(monto ?? 0).toFixed(2)}` : 'Devolver'" severity="danger" :loading="enviando" :disabled="!!problema" @click="confirmar">
              <template #icon><icon name="undo" class="mr-1" /></template>
            </Button>
          </div>
        </template>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm'
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { HttpError } from '@/core/http'
import { notify } from '@/core/notify'
import { etiquetaEstado as etiquetaPago } from '@/core/pagina-web/filtro'
import { fetchTransaccion, marcarNoSalio, reembolsarTransaccion } from '@/core/pago/api'
import {
  AUTENTICACION,
  ESTADOS_REEMBOLSO,
  comoQuedo,
  etiquetaEstado,
  marcableNoSalio,
  problemaDelMonto,
  quetzales,
  resolucion,
} from '@/core/pago/transacciones'
import type { DetalleTransaccion, EstadoTransaccion, Reembolso } from '@/core/pago/types'

const props = defineProps<{ empresa: number; id: string }>()
const emit = defineEmits<{
  /** Abrir otra transacción (una relacionada). */
  abrir: [id: string]
  /** Se intentó una devolución (para refrescar lo que se está viendo). */
  devuelto: []
}>()

const confirm = useConfirm()
const detalle = ref<DetalleTransaccion | null>(null)
const cargando = ref(false)
const error = ref<string | null>(null)
const monto = ref<number | null>(null)
const motivo = ref('')
const enviando = ref(false)
/** La devolución sin respuesta que se está marcando como «no salió». */
const marcando = ref<number | null>(null)
const motivoNoSalio = ref('')
const ahora = ref(Date.now())
const reloj = setInterval(() => (ahora.value = Date.now()), 30_000)
onBeforeUnmount(() => clearInterval(reloj))

const t = computed(() => detalle.value?.transaccion ?? null)
const DEVOLUCIONES: EstadoTransaccion[] = ['anulacion', 'reembolso', 'reverso']
const topeCentavos = computed(() => detalle.value?.tope?.monto.centavos ?? 0)
const problema = computed(() => problemaDelMonto(monto.value, topeCentavos.value) ?? (motivo.value.trim().length < 5 ? 'Escriba el motivo.' : null))

async function cargar() {
  cargando.value = true
  error.value = null
  try {
    mostrar(await fetchTransaccion(props.empresa, props.id))
  } catch (e) {
    error.value = e instanceof HttpError ? e.message : 'No se pudo consultar la transacción.'
  } finally {
    cargando.value = false
  }
}

function mostrar(d: DetalleTransaccion) {
  detalle.value = d
  monto.value = d.tope && d.tope.monto.centavos > 0 ? d.tope.monto.centavos / 100 : null
}

function confirmar() {
  if (problema.value || monto.value === null) return
  const texto = `Q ${quetzales(Math.round(monto.value * 100))}`
  const total = t.value?.monto && Math.round(monto.value * 100) === t.value.monto.centavos
  confirm.require({
    header: 'Devolver a la tarjeta',
    message: `Se devolverán ${texto} a la tarjeta${t.value?.tarjeta.ultimos4 ? ` terminada en ${t.value.tarjeta.ultimos4}` : ''}. ${total ? 'Si el lote del día no ha cerrado se anula el cobro; si ya cerró, se reembolsa.' : 'Es una parte del cobro: va como reembolso.'} No se puede deshacer.`,
    acceptProps: { label: `Devolver ${texto}`, severity: 'danger' },
    rejectProps: { label: 'Cancelar', severity: 'secondary' },
    accept: devolver,
  })
}

async function devolver() {
  if (monto.value === null) return
  enviando.value = true
  try {
    const r = await reembolsarTransaccion(props.empresa, props.id, quetzales(Math.round(monto.value * 100)), motivo.value.trim())
    const quedo = comoQuedo(r.reembolso, r.detalle.reembolsos)
    const tipo = quedo.tipo === 'anulacion' ? 'Anulación' : 'Reembolso'
    if (quedo.estado === 'aprobado') notify.success(`${tipo} de ${quedo.monto.texto} aprobado.`)
    else if (quedo.estado === 'incierto') notify.warning(quedo.mensaje ?? 'La pasarela no respondió.')
    else notify.error(`La pasarela no aceptó la devolución${quedo.mensaje ? `: ${quedo.mensaje}` : '.'}`)
    motivo.value = ''
    mostrar(r.detalle)
    emit('devuelto')
  } catch (e) {
    notify.error(e instanceof HttpError ? e.message : 'No se pudo devolver.')
    void cargar()
  } finally {
    enviando.value = false
  }
}

function abrirNoSalio(r: Reembolso) {
  marcando.value = r.id
  motivoNoSalio.value = ''
}

function confirmarNoSalio(r: Reembolso) {
  if (motivoNoSalio.value.trim().length < 5) return
  confirm.require({
    header: 'Marcar como «no salió»',
    message: `La devolución de ${r.monto.texto} quedará rechazada y ese monto se podrá volver a devolver. Antes se consulta la pasarela: si la muestra, queda aprobada.`,
    acceptProps: { label: 'Marcar como no salió', severity: 'warn' },
    rejectProps: { label: 'Cancelar', severity: 'secondary' },
    accept: () => void noSalio(r),
  })
}

async function noSalio(r: Reembolso) {
  enviando.value = true
  try {
    const res = await marcarNoSalio(props.empresa, props.id, r.id, motivoNoSalio.value.trim())
    if (res.reembolso.estado === 'aprobado') notify.success('La pasarela sí muestra la devolución: quedó aprobada.')
    else notify.success(`Marcada como «no salió»: ${res.reembolso.monto.texto} se puede volver a devolver.`)
    marcando.value = null
    mostrar(res.detalle)
    emit('devuelto')
  } catch (e) {
    notify.error(e instanceof HttpError ? e.message : 'No se pudo marcar la devolución.')
    void cargar()
  } finally {
    enviando.value = false
  }
}

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

const hora = (iso: string) => new Intl.DateTimeFormat('es-GT', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

watch(() => [props.empresa, props.id], () => void cargar(), { immediate: true })
</script>

<style scoped>
.relacionada {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 0.5rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: 0.5rem;
  padding: 0.375rem 0.5rem;
  background: transparent;
  color: inherit;
  text-align: left;
  cursor: pointer;
}
.relacionada:hover {
  background: var(--p-content-hover-background);
}
.incierta {
  background: color-mix(in srgb, var(--p-amber-500) 12%, transparent);
}
.enlace {
  border: 0;
  padding: 0;
  background: transparent;
  color: var(--p-primary-color);
  cursor: pointer;
  text-decoration: underline;
}
</style>
