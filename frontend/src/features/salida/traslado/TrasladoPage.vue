<!--
  Traslado de boletos (ADR-079), ruta `/salidas/:id/traslado`. Dos casos:

  - «Cambiar bus» (`?bus=`): la salida toma otro bus, de cualquier
    distribución; a la derecha, el bus nuevo vacío. Al guardar no puede
    quedar ningún boleto en el bus anterior.
  - «Pasar a otra salida» (`?salida=`): a la derecha, otra salida de la misma
    empresa con sus boletos; se pasa en los dos sentidos.

  Seleccionar (tocar asientos), Mover (la selección o, sin ella, todos los
  de la izquierda, por posición en el bus; los que chocan quedan marcados),
  arrastrar un asiento a otro (si está ocupado, intercambian), Revertir,
  Guardar e informe en PDF del traslado guardado. `?modo=salida` abre en el
  segundo caso sin salida elegida. Reglas en `core/traslado/plan.ts`.
  Contenido angosto: un croquis debajo del otro; desde 56rem, lado a lado.
-->
<template>
  <div class="@container flex flex-col gap-4">
    <section class="flex flex-col gap-3">
      <div class="flex flex-wrap items-start justify-between gap-3">
        <div class="min-w-0">
          <div class="text-lg font-semibold">
            {{ guardado ? 'Traslado guardado' : 'Traslado de boletos' }}
          </div>
          <div v-if="salida" class="text-sm text-muted-color">
            Salida #{{ salida.id }} ·
            <span class="first-letter:uppercase">{{ fechaLarga(salida.salida) }}</span> ·
            {{ salida.ruta.nombre
            }}<template v-if="salida.bus"> · bus {{ salida.bus.codigo }}</template>
          </div>
        </div>
        <Button label="Salidas" severity="secondary" text size="small" @click="volver">
          <template #icon><icon name="arrow-back" class="mr-1" /></template>
        </Button>
      </div>

      <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

      <div v-if="!guardado && salida" class="flex flex-col gap-3 @2xl:flex-row @2xl:items-end">
        <SelectButton
          v-model="modo"
          :options="MODOS"
          option-label="etiqueta"
          option-value="valor"
          :allow-empty="false"
          aria-label="Qué hacer"
          @update:model-value="cambiarModo"
        />
        <label v-if="modo === 'bus'" class="flex min-w-0 flex-1 flex-col gap-1">
          <span class="text-xs font-medium text-muted-color">Bus nuevo</span>
          <Select
            :model-value="destinoId"
            :options="buses"
            :option-label="etiquetaBus"
            option-value="id"
            filter
            :filter-fields="['codigo', 'matricula']"
            fluid
            placeholder="Elija el bus"
            :empty-message="'Ningún otro bus de la empresa con croquis'"
            @update:model-value="elegirDestino"
          >
            <template #option="{ option }"
              ><BusOpcionItem :bus="option" :empresas="empresas" :clases="clases"
            /></template>
          </Select>
        </label>
        <label v-else class="flex min-w-0 flex-1 flex-col gap-1">
          <span class="text-xs font-medium text-muted-color">Salida a la que se pasan</span>
          <Select
            :model-value="destinoId"
            :options="candidatas"
            :option-label="etiquetaCandidata"
            option-value="id"
            filter
            fluid
            placeholder="Elija la salida"
            :loading="cargandoCandidatas"
            empty-message="No hay salidas de la empresa cerca de esa fecha"
            @update:model-value="elegirDestino"
          >
            <template #option="{ option }">
              <div class="flex w-full items-center justify-between gap-2">
                <span class="min-w-0 truncate">{{ etiquetaCandidata(option) }}</span>
                <span
                  class="shrink-0 text-xs tabular-nums text-muted-color"
                  :title="`${option.compatibles} boletos de esta salida viajan también en ella`"
                  >{{ option.vendidos }}/{{ option.capacidad }} ·
                  {{ option.compatibles }} compatibles</span
                >
              </div>
            </template>
          </Select>
        </label>
      </div>
    </section>

    <Skeleton v-if="cargando" height="20rem" />

    <template v-else-if="vista && plan">
      <div v-if="!guardado" class="flex flex-col gap-2">
        <Message v-if="vista.choque" severity="error" :closable="false"
          >El bus {{ vista.destino.bus.codigo }} está en otro viaje a esa hora: salida #{{
            vista.choque.id
          }}
          ({{ vista.choque.ruta }}, {{ fechaLarga(vista.choque.fecha) }}).</Message
        >
        <Message v-if="enLegado" severity="warn" :closable="false"
          >{{ enLegado }} boleto(s) también están en el sistema anterior: mientras la sincronización
          esté encendida solo pueden quedar en el mismo número de asiento y la misma
          salida.</Message
        >
        <Message v-if="modoBus && !vista.origen.boletos.length" severity="info" :closable="false"
          >La salida no tiene boletos vendidos: al guardar solo cambia el bus.</Message
        >
      </div>
      <Message v-else severity="success" :closable="false">
        {{ guardado.movidos }} boleto(s) trasladados. Genere el informe para avisar a cada pasajero
        su asiento nuevo.
      </Message>

      <div
        class="flex flex-wrap items-center gap-2"
        role="toolbar"
        aria-label="Acciones del traslado"
      >
        <template v-if="!guardado">
          <Button
            :label="seleccion.size ? `Quitar selección (${seleccion.size})` : 'Seleccionar todos'"
            severity="secondary"
            outlined
            size="small"
            :disabled="!hayEnOrigen && !seleccion.size"
            @click="alternarTodos"
          >
            <template #icon
              ><icon :name="seleccion.size ? 'deselect' : 'select-all'" class="mr-1"
            /></template>
          </Button>
          <Button
            :label="seleccionados.length ? `Mover (${seleccionados.length})` : 'Mover todos'"
            size="small"
            :disabled="!hayEnOrigen"
            v-tooltip.top="'Pasa al otro bus por posición; los que chocan quedan marcados con !'"
            @click="moverPorPosicion"
          >
            <template #icon><icon name="arrow-forward" class="mr-1" /></template>
          </Button>
          <Button
            label="Revertir"
            severity="secondary"
            outlined
            size="small"
            :disabled="!cambios.length"
            @click="revertir"
          >
            <template #icon><icon name="undo" class="mr-1" /></template>
          </Button>
          <Button
            label="Guardar"
            severity="success"
            size="small"
            :disabled="!puedeGuardar"
            :loading="guardando"
            v-tooltip.top="motivoNoGuardar"
            @click="confirmarGuardar"
          >
            <template #icon><icon name="save-outline" class="mr-1" /></template>
          </Button>
        </template>
        <Button
          label="Generar informe"
          :severity="guardado ? 'primary' : 'secondary'"
          :outlined="!guardado"
          size="small"
          :disabled="!guardado"
          :loading="generando"
          v-tooltip.top="guardado ? null : 'Se genera al guardar el traslado'"
          @click="informe"
        >
          <template #icon><icon name="picture-as-pdf-outline" class="mr-1" /></template>
        </Button>
        <span v-if="!guardado" class="ml-auto text-xs text-muted-color"
          >Toque un asiento para seleccionarlo; toque uno libre para colocarlo ahí o arrástrelo
          (sobre uno ocupado, intercambian).</span
        >
      </div>

      <div class="grid grid-cols-1 items-start gap-6 @4xl:grid-cols-2">
        <CroquisTraslado
          v-for="l in LADOS"
          :key="l"
          :vista="vista"
          :plan="plan"
          :lado="l"
          :titulo="tituloLado(l)"
          :seleccion="seleccion"
          :conflictos="conflictos"
          :arrastrando="arrastre.arrastrando.value"
          :sobre="arrastre.sobre.value"
          :editable="!guardado"
          @tocar="tocar"
          @arrastrar="arrastre.iniciar"
        />
      </div>

      <section v-if="detalle.length" class="flex flex-col gap-2">
        <h2 class="m-0 text-sm font-medium">Asiento seleccionado</h2>
        <ul class="m-0 flex list-none flex-col gap-1 p-0 text-sm">
          <li v-for="b in detalle" :key="b.id">
            <b>{{ b.pasajero }}</b> · {{ b.trayecto }}
            <span class="text-muted-color"
              >· boleto {{ b.id }} · venta {{ b.venta
              }}{{ b.documento ? ` · ${b.documento}` : '' }}</span
            >
          </li>
        </ul>
      </section>

      <section v-if="cambios.length || pendientesLista.length" class="flex flex-col gap-2">
        <h2 class="m-0 text-sm font-medium">
          {{ guardado ? 'Trasladados' : 'Cambios' }} ({{ cambios.length }})<span
            v-if="pendientesLista.length"
            class="font-normal text-red-600"
          >
            · {{ pendientesLista.length }} sin lugar en el bus nuevo</span
          >
        </h2>
        <ul class="m-0 grid list-none grid-cols-1 gap-x-6 gap-y-1 p-0 text-sm @2xl:grid-cols-2">
          <li v-for="c in filasCambio" :key="c.boleto.id" class="flex min-w-0 items-baseline gap-2">
            <span class="shrink-0 tabular-nums" :class="c.pendiente ? 'text-red-600' : ''"
              >{{ c.antes }} → {{ c.ahora }}</span
            >
            <span class="min-w-0 truncate">{{ c.boleto.pasajero }}</span>
          </li>
        </ul>
      </section>
    </template>

    <div
      v-if="arrastre.arrastrando.value"
      class="tr-fantasma"
      :style="{ left: `${arrastre.puntero.value.x}px`, top: `${arrastre.puntero.value.y}px` }"
      aria-hidden="true"
    >
      {{ numeroArrastrado }}
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref, shallowRef, watch } from 'vue'
import { useConfirm } from 'primevue/useconfirm'
import { notify } from '@/core/notify'
import { fetchDetalle, fetchOpciones } from '@/core/salida/api'
import type { BusOpcion, DetalleSalida, OpcionesSalidas } from '@/core/salida/types'
import {
  fetchCandidatas,
  fetchInformeTraslado,
  fetchVistaTraslado,
  guardarTraslado,
} from '@/core/traslado/api'
import {
  asientoEn,
  boletos,
  boletosEn,
  cambiados,
  colocar,
  inicial,
  LADOS,
  pedido,
  pendientes,
  porPosicion,
  reservadoEn,
  type Lugar,
  type Plan,
} from '@/core/traslado/plan'
import type {
  BoletoTraslado,
  Lado,
  ModoTraslado,
  ResultadoTraslado,
  SalidaCandidata,
  VistaTraslado,
} from '@/core/traslado/types'
import BusOpcionItem from '../BusOpcionItem.vue'
import CroquisTraslado from './CroquisTraslado.vue'
import { useArrastre } from './useArrastre'

defineOptions({ name: 'TrasladoPage' })

const MODOS: Array<{ valor: ModoTraslado; etiqueta: string }> = [
  { valor: 'bus', etiqueta: 'Cambiar bus' },
  { valor: 'salida', etiqueta: 'Pasar a otra salida' },
]

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()

const salidaId = computed(() => Number(route.params.id))
const salida = shallowRef<DetalleSalida | null>(null)
const opciones = shallowRef<OpcionesSalidas | null>(null)
const candidatas = ref<SalidaCandidata[]>([])
const cargandoCandidatas = ref(false)
const modo = ref<ModoTraslado>(
  route.query.modo === 'salida' || route.query.salida ? 'salida' : 'bus',
)
const destinoId = ref<number | null>(Number(route.query[modo.value]) || null)

const vista = shallowRef<VistaTraslado | null>(null)
const plan = shallowRef<Plan | null>(null)
const seleccion = ref(new Set<string>())
const conflictos = ref(new Set<number>())
const cargando = ref(false)
const error = ref('')
const guardando = ref(false)
const guardado = shallowRef<ResultadoTraslado | null>(null)
const generando = ref(false)

const modoBus = computed(() => vista.value?.modo === 'bus')
const empresas = computed(
  () => new Map((opciones.value?.empresas ?? []).map((e) => [e.id, e.nombre])),
)
const clases = computed(() => new Map((opciones.value?.clases ?? []).map((c) => [c.id, c.nombre])))
/** Otro bus de la empresa de la salida, con croquis. */
const buses = computed<BusOpcion[]>(() =>
  (opciones.value?.buses ?? []).filter(
    (b) =>
      b.id !== salida.value?.bus?.id &&
      b.croquisId != null &&
      (!salida.value?.empresa || b.empresaId === salida.value.empresa.id),
  ),
)
const etiquetaBus = (b: BusOpcion) => [b.codigo, b.matricula].filter(Boolean).join(' · ')
const etiquetaCandidata = (s: SalidaCandidata) =>
  `#${s.id} · ${fechaCorta(s.fecha)} · ${s.ruta}${s.bus ? ` · bus ${s.bus}` : ''}`

const tituloLado = (l: Lado) =>
  l === 'origen'
    ? modoBus.value
      ? 'Bus actual'
      : 'Esta salida'
    : modoBus.value
      ? 'Bus nuevo'
      : 'Otra salida'

// Carga -------------------------------------------------------------------
async function cargarSalida() {
  try {
    salida.value = await fetchDetalle(salidaId.value)
  } catch (e) {
    error.value = mensaje(e)
  }
}

async function cargarOpciones() {
  if (opciones.value) return
  try {
    opciones.value = await fetchOpciones()
  } catch (e) {
    error.value = mensaje(e)
  }
}

async function cargarCandidatas() {
  cargandoCandidatas.value = true
  try {
    candidatas.value = (await fetchCandidatas(salidaId.value)).items
  } catch (e) {
    error.value = mensaje(e)
  } finally {
    cargandoCandidatas.value = false
  }
}

let pedidoVista = 0
async function cargarVista() {
  const n = ++pedidoVista
  vista.value = null
  plan.value = null
  seleccion.value = new Set()
  conflictos.value = new Set()
  if (!destinoId.value) return
  cargando.value = true
  error.value = ''
  try {
    const v = await fetchVistaTraslado(salidaId.value, modo.value, destinoId.value)
    if (n !== pedidoVista) return
    vista.value = v
    plan.value = inicial(v)
  } catch (e) {
    if (n === pedidoVista) error.value = mensaje(e)
  } finally {
    if (n === pedidoVista) cargando.value = false
  }
}

function cambiarModo(m: ModoTraslado) {
  destinoId.value = null
  void router.replace({ query: { modo: m } })
  void (m === 'bus' ? cargarOpciones() : cargarCandidatas())
  void cargarVista()
}

function elegirDestino(id: number | null) {
  destinoId.value = id
  void router.replace({ query: { modo: modo.value, ...(id ? { [modo.value]: String(id) } : {}) } })
  void cargarVista()
}

watch(
  salidaId,
  () => {
    guardado.value = null
    void cargarSalida()
    void (modo.value === 'bus' ? cargarOpciones() : cargarCandidatas())
    void cargarVista()
  },
  { immediate: true },
)

// Selección y movimientos ----------------------------------------------------
const clave = (l: Lugar) => `${l.lado}:${l.asiento}`
const desdeClave = (k: string): Lugar => {
  const [lado, asiento] = k.split(':')
  return { lado: lado as Lado, asiento: Number(asiento) }
}

/** Boletos de los asientos seleccionados. */
const seleccionados = computed(() =>
  vista.value && plan.value
    ? [...seleccion.value].flatMap((k) =>
        boletosEn(vista.value!, plan.value!, desdeClave(k)).map((b) => b.id),
      )
    : [],
)
const hayEnOrigen = computed(
  () =>
    !!vista.value &&
    !!plan.value &&
    boletos(vista.value).some((b) => plan.value!.get(b.id)?.lado === 'origen'),
)

/** Los boletos del asiento seleccionado (si es uno solo). */
const detalle = computed<BoletoTraslado[]>(() =>
  seleccion.value.size === 1 && vista.value && plan.value
    ? boletosEn(vista.value, plan.value, desdeClave([...seleccion.value][0]!))
    : [],
)

function aplicar(nuevo: Plan) {
  plan.value = nuevo
  // Lo que ya no está en conflicto (se movió) deja de marcarse.
  const antes = inicial(vista.value!)
  conflictos.value = new Set(
    [...conflictos.value].filter((id) => {
      const a = antes.get(id)!
      const b = nuevo.get(id)!
      return a.lado === b.lado && a.asiento === b.asiento
    }),
  )
}

function tocar(l: Lugar) {
  if (guardado.value || !vista.value || !plan.value || arrastre.fueArrastre()) return
  const k = clave(l)
  const ocupado = boletosEn(vista.value, plan.value, l).length > 0
  if (ocupado) {
    const s = new Set(seleccion.value)
    if (s.has(k)) s.delete(k)
    else s.add(k)
    seleccion.value = s
    return
  }
  if (reservadoEn(vista.value, l)) {
    notify.info('Reservado en la página web: esa compra está en curso y su asiento no se mueve.')
    return
  }
  if (!seleccion.value.size) return
  if (seleccion.value.size > 1) {
    notify.warning('Para colocar a mano elija un solo asiento (o use «Mover»).')
    return
  }
  colocarDesde(desdeClave([...seleccion.value][0]!), l)
}

function colocarDesde(desde: Lugar, hacia: Lugar) {
  const ids = boletosEn(vista.value!, plan.value!, desde).map((b) => b.id)
  const r = colocar(vista.value!, plan.value!, ids, hacia)
  if (!r.ok) {
    notify.warning(r.motivo)
    return
  }
  aplicar(r.plan)
  seleccion.value = new Set()
}

const arrastre = useArrastre((desde, hacia) => {
  if (!guardado.value) colocarDesde(desde, hacia)
})
const numeroArrastrado = computed(() => {
  const l = arrastre.arrastrando.value
  return l && vista.value ? (asientoEn(vista.value, l)?.numero ?? '') : ''
})

function alternarTodos() {
  if (seleccion.value.size) {
    seleccion.value = new Set()
    return
  }
  const v = vista.value!
  seleccion.value = new Set(
    boletos(v).flatMap((b) =>
      plan.value!.get(b.id)?.lado === 'origen' ? [clave(plan.value!.get(b.id)!)] : [],
    ),
  )
}

function moverPorPosicion() {
  const v = vista.value!
  const ids = seleccionados.value.length ? seleccionados.value : undefined
  const p = porPosicion(v, plan.value!, ids)
  aplicar(p.plan)
  conflictos.value = new Set([...conflictos.value, ...p.conflictos])
  seleccion.value = new Set()
  if (p.conflictos.length)
    notify.warning(
      `${p.movidos.length} movido(s); ${p.conflictos.length} en conflicto (marcados con !): páselos a mano.`,
    )
  else if (p.movidos.length) notify.success(`${p.movidos.length} boleto(s) movidos.`)
}

function revertir() {
  plan.value = inicial(vista.value!)
  seleccion.value = new Set()
  conflictos.value = new Set()
}

// Resumen y guardar -------------------------------------------------------------
const cambios = computed(() =>
  vista.value && plan.value ? cambiados(vista.value, plan.value) : [],
)
const pendientesLista = computed(() =>
  vista.value && plan.value ? pendientes(vista.value, plan.value) : [],
)
const enLegado = computed(() =>
  vista.value?.sincronizacion ? boletos(vista.value).filter((b) => b.legado).length : 0,
)

function lugarTexto(l: Lugar, b: BoletoTraslado): string {
  const v = vista.value!
  const numero = asientoEn(v, l)?.numero ?? b.numero
  return v.modo === 'salida'
    ? `${numero} (#${v[l.lado].salidaId})`
    : `${numero}${l.lado === 'origen' ? ` (bus ${v.origen.bus.codigo})` : ''}`
}

const filasCambio = computed(() => {
  const v = vista.value!
  const antes = inicial(v)
  const pend = new Set(pendientesLista.value.map((b) => b.id))
  return [...cambios.value, ...pendientesLista.value.filter((b) => !cambios.value.includes(b))]
    .map((b) => ({
      boleto: b,
      pendiente: pend.has(b.id),
      antes: lugarTexto(antes.get(b.id)!, b),
      ahora: pend.has(b.id) ? 'sin lugar' : lugarTexto(plan.value!.get(b.id)!, b),
    }))
    .sort((a, b) => a.boleto.numero - b.boleto.numero)
})

const motivoNoGuardar = computed(() => {
  const v = vista.value
  if (!v) return null
  if (v.choque) return 'El bus nuevo está en otro viaje a esa hora.'
  if (pendientesLista.value.length)
    return `Faltan ${pendientesLista.value.length} boleto(s) por pasar al bus nuevo.`
  if (!modoBus.value && !cambios.value.length) return 'No hay cambios.'
  return null
})
const puedeGuardar = computed(() => !!vista.value && !motivoNoGuardar.value)

function confirmarGuardar() {
  const v = vista.value!
  const renumerados = cambios.value.filter(
    (b) => asientoEn(v, plan.value!.get(b.id)!)?.numero !== b.numero,
  ).length
  confirm.require({
    header: modoBus.value
      ? `Cambiar al bus ${v.destino.bus.codigo}`
      : `Trasladar ${cambios.value.length} boleto(s)`,
    message: modoBus.value
      ? `La salida pasa al bus ${v.destino.bus.codigo} con sus ${cambios.value.length} boleto(s); ${renumerados} cambian de número de asiento.`
      : `${cambios.value.length} boleto(s) cambian de lugar entre las salidas #${v.origen.salidaId} y #${v.destino.salidaId}; ${renumerados} cambian de número de asiento.`,
    acceptLabel: 'Guardar',
    rejectLabel: 'Cancelar',
    accept: () => void guardar(),
  })
}

async function guardar() {
  guardando.value = true
  try {
    guardado.value = await guardarTraslado(salidaId.value, pedido(vista.value!, plan.value!))
    seleccion.value = new Set()
    conflictos.value = new Set()
    notify.success(`Traslado guardado: ${guardado.value.movidos} boleto(s).`)
  } catch (e) {
    notify.error(mensaje(e))
  } finally {
    guardando.value = false
  }
}

async function informe() {
  if (!guardado.value) return
  generando.value = true
  try {
    const url = URL.createObjectURL(await fetchInformeTraslado(guardado.value.traslado))
    window.open(url, '_blank', 'noopener')
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch {
    notify.error('No se pudo generar el informe.')
  } finally {
    generando.value = false
  }
}

function volver() {
  void router.push({ name: 'salidas' })
}

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))
const fechaLarga = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(iso))
</script>

<style scoped>
.tr-fantasma {
  position: fixed;
  z-index: 60;
  display: grid;
  place-items: center;
  min-width: 2.2rem;
  height: 2.2rem;
  padding: 0 0.4rem;
  border-radius: 0.6rem;
  transform: translate(-50%, -120%);
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  font-weight: 700;
  pointer-events: none;
  box-shadow: 0 8px 20px -8px color-mix(in srgb, var(--p-text-color) 60%, transparent);
}
</style>
