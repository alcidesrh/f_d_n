<!--
  Cobros por enlace (ADR-077), ruta `/pagos/enlaces` (`pago.enlace`): genera
  un enlace público de un solo pago con tarjeta a la empresa elegida (Rosita
  por defecto), válido por el margen elegido y, con «Crear factura», a
  nombre del titular (CF por defecto; no se guarda como cliente). Quien lo
  abre escribe el monto y el concepto. Abajo, los últimos enlaces de la
  empresa: copiar, anular o reintentar la factura.
-->
<template>
  <div class="@container mx-auto flex w-full max-w-6xl flex-col gap-4">
    <header class="flex flex-col gap-1">
      <h1 class="m-0 flex items-center gap-2 text-xl font-semibold"><icon name="add-link" />Cobros por enlace</h1>
      <p class="m-0 text-sm text-muted-color">Un enlace para que alguien pague con tarjeta a una empresa, sin boletos. Quien lo abre escribe cuánto y por qué; se paga una sola vez.</p>
    </header>

    <Message v-if="errorOpciones" severity="error" :closable="false">{{ errorOpciones }}</Message>
    <Skeleton v-else-if="!opciones" height="12rem" />
    <p v-else-if="!opciones.empresas.length" class="m-0 py-10 text-center text-sm text-muted-color">No tiene empresas en su alcance para generar enlaces.</p>
    <template v-else>
      <form class="superficie-borde flex flex-col gap-4" @submit.prevent="generar">
        <div class="grid grid-cols-1 gap-3 @lg:grid-cols-[minmax(12rem,1fr)_auto]">
          <label class="flex flex-col gap-1">
            <span class="text-xs font-medium">Empresa que cobra</span>
            <Select v-model="form.empresa" :options="opciones.empresas" option-label="nombre" option-value="id" fluid />
          </label>
          <div class="flex flex-col gap-1">
            <span id="enlace-margen" class="text-xs font-medium">El enlace vale por</span>
            <div class="flex gap-2" role="group" aria-labelledby="enlace-margen">
              <InputNumber v-model="form.cantidad" :min="1" :max-fraction-digits="0" :use-grouping="false" show-buttons button-layout="horizontal" input-class="w-16 text-center" aria-label="Cantidad" />
              <Select v-model="form.unidad" :options="opciones.unidades" option-label="label" option-value="value" class="w-32" aria-label="Unidad" />
            </div>
          </div>
        </div>

        <label class="flex items-center gap-2 text-sm">
          <Checkbox v-model="form.facturar" binary input-id="enlace-factura" />
          Crear factura
        </label>

        <!-- Titular de la factura: como al vender un boleto, CF por defecto; con NIT sale a nombre de la razón social de la SAT. -->
        <div v-if="form.facturar" class="grid grid-cols-1 gap-3 @lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)]">
          <label class="flex flex-col gap-1">
            <span class="text-xs font-medium">NIT</span>
            <InputText v-model="form.nit" placeholder="CF" :invalid="!nitAceptable" fluid />
            <span class="text-xs text-muted-color">{{ ayudaNit }}</span>
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-xs font-medium">Nombre en la factura</span>
            <InputText v-model="form.nombre" :readonly="consulta.estado === 'encontrado'" maxlength="255" fluid />
            <span class="text-xs text-muted-color">{{ consulta.estado === 'encontrado' ? 'El que registra la SAT para ese NIT.' : consulta.nit === 'CF' ? 'Si no se escribe, consumidor final.' : 'El nombre o la razón social del titular.' }}</span>
          </label>
          <label class="flex flex-col gap-1">
            <span class="text-xs font-medium">Correo para la factura (opcional)</span>
            <InputText v-model="form.correo" type="email" inputmode="email" maxlength="180" fluid />
          </label>
        </div>
        <Message v-if="form.facturar && consulta.estado === 'inexistente'" severity="warn" size="small" :closable="false">La SAT no reconoce ese NIT. Revíselo o use CF.</Message>

        <div class="flex flex-wrap items-center justify-between gap-3">
          <span class="text-xs text-muted-color">{{ problema ?? `Vencerá ${vencimiento}.` }}</span>
          <Button type="submit" label="Generar enlace" :loading="generando" :disabled="!!problema || consulta.estado === 'buscando' || consulta.estado === 'inexistente'">
            <template #icon><icon name="add-link" class="mr-1" /></template>
          </Button>
        </div>
      </form>

      <Message v-if="nuevo" severity="success" :closable="false">
        <div class="flex flex-col gap-2">
          <span class="font-medium">Enlace listo. Vale hasta el {{ fechaHora(nuevo.expira) }}{{ nuevo.factura ? `, con factura a ${nuevo.factura.nombre} (${nuevo.factura.nit})` : ', sin factura' }}.</span>
          <div class="flex gap-2">
            <InputText :model-value="nuevo.url" readonly class="min-w-0 flex-1 font-mono text-xs" aria-label="Enlace de cobro" @focus="($event.target as HTMLInputElement).select()" />
            <Button :label="copiado === nuevo.id ? 'Copiado' : 'Copiar'" severity="success" @click="copiar(nuevo)">
              <template #icon><icon name="content-copy-outline" class="mr-1" /></template>
            </Button>
          </div>
        </div>
      </Message>

      <section class="flex flex-col gap-2" aria-label="Enlaces generados">
        <div class="flex items-center justify-between gap-2">
          <h2 class="m-0 text-base font-semibold">Últimos enlaces de {{ nombreEmpresa }}</h2>
          <Button v-tooltip.left="'Actualizar'" severity="secondary" text rounded aria-label="Actualizar" :loading="cargando" @click="cargar()">
            <template #icon><icon name="refresh" /></template>
          </Button>
        </div>
        <Message v-if="errorLista" severity="error" :closable="false">{{ errorLista }}</Message>
        <DataTable v-else :value="enlaces ?? []" :loading="cargando && !enlaces" data-key="id" size="small" striped-rows class="text-sm">
          <template #empty><p class="m-0 py-6 text-center text-sm text-muted-color">Todavía no hay enlaces de esta empresa.</p></template>
          <Column header="Generado">
            <template #body="{ data }">
              <div class="whitespace-nowrap">{{ fechaHora(data.creado) }}</div>
              <div class="text-xs text-muted-color">{{ data.creadoPor ?? '—' }} · {{ data.vigencia }}</div>
            </template>
          </Column>
          <Column header="Estado">
            <template #body="{ data }">
              <Tag :value="ESTADOS_ENLACE[data.estado as EstadoEnlace].etiqueta" :severity="ESTADOS_ENLACE[data.estado as EstadoEnlace].severidad" />
              <div class="mt-1 whitespace-nowrap text-xs text-muted-color">{{ detalleEstado(data) }}</div>
            </template>
          </Column>
          <Column header="Pago">
            <template #body="{ data }">
              <template v-if="data.pago">
                <div><span class="font-medium tabular-nums">{{ data.pago.monto.texto }}</span> · {{ data.pago.concepto }}</div>
                <div class="text-xs text-muted-color">
                  {{ data.pago.pagador }} · {{ data.pago.tarjeta }}<template v-if="data.estado === 'pagado' && data.pago.autorizacion"> · Aut. {{ data.pago.autorizacion }}</template>
                </div>
                <div v-if="data.pago.estado !== 'aprobado'" class="text-xs" :class="data.pago.estado === 'reembolso_pendiente' ? 'text-red-600' : 'text-muted-color'">
                  Último intento: {{ ESTADOS_INTENTO[data.pago.estado as EstadoIntento] }}{{ data.pago.mensaje ? ` — ${data.pago.mensaje}` : '' }}
                </div>
              </template>
              <span v-else class="text-xs text-muted-color">Sin intentos</span>
            </template>
          </Column>
          <Column header="Factura">
            <template #body="{ data }">
              <template v-if="data.factura">
                <div>{{ data.factura.nombre }}</div>
                <div class="text-xs text-muted-color">
                  NIT {{ data.factura.nit }}<template v-if="data.factura.estado === 'certificada'"> · {{ data.factura.serie }}-{{ data.factura.numero }}</template>
                </div>
                <div v-if="data.factura.estado === 'pendiente'" class="text-xs text-orange-600">Pendiente{{ data.factura.error ? `: ${data.factura.error}` : ' de certificar' }}</div>
              </template>
              <span v-else class="text-xs text-muted-color">Sin factura</span>
            </template>
          </Column>
          <Column class="w-0">
            <template #body="{ data }">
              <div class="flex justify-end gap-1">
                <Button v-if="data.estado === 'vigente'" v-tooltip.left="copiado === data.id ? 'Copiado' : 'Copiar enlace'" severity="secondary" text rounded size="small" aria-label="Copiar enlace" @click="copiar(data)">
                  <template #icon><icon name="content-copy-outline" /></template>
                </Button>
                <Button v-if="data.factura?.pdf" v-tooltip.left="'Ver factura'" as="a" :href="data.factura.pdf" target="_blank" rel="noopener" severity="secondary" text rounded size="small" aria-label="Ver factura">
                  <template #icon><icon name="receipt-long-outline" /></template>
                </Button>
                <Button v-if="data.factura?.estado === 'pendiente' && data.estado === 'pagado'" v-tooltip.left="'Reintentar la factura'" severity="warn" text rounded size="small" aria-label="Reintentar la factura" :loading="ocupado === data.id" @click="facturar(data)">
                  <template #icon><icon name="refresh" /></template>
                </Button>
                <Button v-if="data.estado === 'vigente'" v-tooltip.left="'Anular'" severity="danger" text rounded size="small" aria-label="Anular" :loading="ocupado === data.id" @click="anular(data)">
                  <template #icon><icon name="block" /></template>
                </Button>
              </div>
            </template>
          </Column>
        </DataTable>
      </section>
    </template>
  </div>
</template>

<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm'
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { HttpError } from '@/core/http'
import { notify } from '@/core/notify'
import { anularEnlace, consultarNitEnlace, facturarEnlace, fetchEnlaces, fetchOpcionesEnlaces, generarEnlace } from '@/core/pago/api'
import { ESTADOS_ENLACE, ESTADOS_INTENTO, NOMBRE_CF, formularioInicial, problemaDelFormulario, solicitudEnlace } from '@/core/pago/enlaces'
import type { EnlaceCobro, EstadoEnlace, EstadoIntento, OpcionesEnlaces } from '@/core/pago/types'
import { nitValido, normalizarNit } from '@/core/venta/nit'

const confirm = useConfirm()
const opciones = ref<OpcionesEnlaces | null>(null)
const errorOpciones = ref<string | null>(null)
const form = ref(formularioInicial())
const generando = ref(false)
const nuevo = ref<EnlaceCobro | null>(null)
const enlaces = ref<EnlaceCobro[] | null>(null)
const cargando = ref(false)
const errorLista = ref<string | null>(null)
const ocupado = ref<number | null>(null)
const copiado = ref<number | null>(null)

const problema = computed(() => problemaDelFormulario(form.value))
const nombreEmpresa = computed(() => opciones.value?.empresas.find((e) => e.id === form.value.empresa)?.nombre ?? '')
const nitAceptable = computed(() => nitValido(form.value.nit))

const fechaHora = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/** «en 1 hora», «en 3 días»: lo que va a durar si se genera ahora. */
const vencimiento = computed(() => {
  const unidad = opciones.value?.unidades.find((u) => u.value === form.value.unidad)?.label.toLowerCase() ?? ''
  const n = form.value.cantidad ?? 0
  return `en ${n} ${n === 1 ? unidad.replace(/es$|s$/, '') : unidad}`
})

// NIT del titular: al escribir uno válido se busca la razón social en la SAT; el nombre del NIT anterior ya no aplica.
const consulta = reactive<{ nit: string; estado: 'cf' | 'buscando' | 'encontrado' | 'inexistente' | 'sin_respuesta' }>({ nit: 'CF', estado: 'cf' })
const ayudaNit = computed(() =>
  ({
    cf: 'CF = consumidor final.',
    buscando: 'Buscando en la SAT…',
    encontrado: 'Encontrado en la SAT.',
    inexistente: 'La SAT no lo reconoce.',
    sin_respuesta: 'La SAT no respondió: se usa el nombre escrito.',
  })[consulta.estado],
)
let esperaNit: ReturnType<typeof setTimeout> | undefined
watch(
  () => normalizarNit(form.value.nit),
  (nit) => {
    if (nit === consulta.nit) return
    clearTimeout(esperaNit)
    if (consulta.estado === 'encontrado' || (nit !== 'CF' && form.value.nombre === NOMBRE_CF)) form.value.nombre = ''
    if (nit === 'CF' && !form.value.nombre.trim()) form.value.nombre = NOMBRE_CF
    consulta.nit = nit
    consulta.estado = 'cf'
    if (nit !== 'CF' && nitValido(nit)) esperaNit = setTimeout(() => buscarNit(nit), 400)
  },
)
onBeforeUnmount(() => clearTimeout(esperaNit))

async function buscarNit(nit: string) {
  consulta.estado = 'buscando'
  try {
    const r = await consultarNitEnlace(nit)
    if (consulta.nit !== nit) return
    consulta.estado = 'encontrado'
    form.value.nombre = r.nombre
  } catch (e) {
    if (consulta.nit !== nit) return
    consulta.estado = e instanceof HttpError && e.status === 404 ? 'inexistente' : 'sin_respuesta'
  }
}

async function cargar() {
  const empresa = form.value.empresa
  if (empresa === null) return
  cargando.value = true
  errorLista.value = null
  try {
    const r = await fetchEnlaces(empresa)
    if (form.value.empresa === empresa) enlaces.value = r.items
  } catch (e) {
    errorLista.value = e instanceof HttpError ? e.message : 'No se pudieron cargar los enlaces.'
  } finally {
    cargando.value = false
  }
}

watch(
  () => form.value.empresa,
  () => {
    enlaces.value = null
    nuevo.value = null
    void cargar()
  },
)

async function generar() {
  if (problema.value) return
  generando.value = true
  try {
    nuevo.value = await generarEnlace(solicitudEnlace(form.value))
    await copiar(nuevo.value, true)
    void cargar()
  } catch (e) {
    notify.error(e instanceof HttpError ? e.message : 'No se pudo generar el enlace.')
  } finally {
    generando.value = false
  }
}

async function copiar(enlace: EnlaceCobro, silencio = false) {
  try {
    await navigator.clipboard.writeText(enlace.url)
    copiado.value = enlace.id
    setTimeout(() => (copiado.value = copiado.value === enlace.id ? null : copiado.value), 1500)
  } catch {
    if (!silencio) notify.error('No se pudo copiar: selecciónelo a mano.')
  }
}

function anular(enlace: EnlaceCobro) {
  confirm.require({
    header: 'Anular enlace',
    message: 'Quien tenga el enlace ya no podrá pagarlo. No se puede deshacer.',
    acceptProps: { label: 'Anular', severity: 'danger' },
    rejectProps: { label: 'Cancelar', severity: 'secondary' },
    accept: () => void actuar(enlace, anularEnlace, 'Enlace anulado'),
  })
}

const facturar = (enlace: EnlaceCobro) => actuar(enlace, facturarEnlace, 'Factura certificada')

async function actuar(enlace: EnlaceCobro, accion: (id: number) => Promise<EnlaceCobro>, aviso: string) {
  ocupado.value = enlace.id
  try {
    const fila = await accion(enlace.id)
    enlaces.value = (enlaces.value ?? []).map((e) => (e.id === fila.id ? fila : e))
    if (nuevo.value?.id === fila.id) nuevo.value = fila.estado === 'vigente' ? fila : null
    notify.success(aviso)
  } catch (e) {
    notify.error(e instanceof HttpError ? e.message : 'No se pudo completar.')
    void cargar()
  } finally {
    ocupado.value = null
  }
}

/** Debajo del estado: hasta cuándo vale, cuándo venció o se anuló, o cuándo se pagó. */
function detalleEstado(e: EnlaceCobro): string {
  switch (e.estado) {
    case 'vigente':
      return `Hasta ${fechaHora(e.expira)}`
    case 'vencido':
      return `Venció ${fechaHora(e.expira)}`
    case 'anulado':
      return `${e.anuladoPor ?? ''} · ${e.anulado ? fechaHora(e.anulado) : ''}`
    case 'pagado':
      return e.pago ? fechaHora(e.pago.fecha) : ''
  }
}

onMounted(async () => {
  try {
    const r = await fetchOpcionesEnlaces()
    opciones.value = r
    form.value = formularioInicial(r.predeterminada)
  } catch (e) {
    errorOpciones.value = e instanceof HttpError ? e.message : 'No se pudieron cargar las empresas.'
  }
})
</script>
