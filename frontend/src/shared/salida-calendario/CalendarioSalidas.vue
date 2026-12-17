<!--
  El calendario de salidas listo para una pantalla: los controles (fecha,
  días, hora, empresa), la leyenda de rutas, los avisos, el rango de horas
  (`RangoHoras`, solo con la grilla) y la grilla (un día
  por columna con la fecha en medio, una fila por hora de salida). Lo usan
  las salidas (como grilla o solo como filtro del listado, `grilla=false`) y
  los boletos (pulsar una salida filtra sus boletos).

  Al montarse vuelve a hoy (o a `?fecha=AAAA-MM-DD`) con un día (en la grilla,
  los que quepan) y la hora actual a la vista; cualquier cambio del filtro vuelve a pedir y la fecha
  elegida queda en la URL. Se refresca solo cada minuto. Pulsar una salida
  emite `abrir` (en modo selección, la marca); `eliminar` pide borrar las
  marcadas. Lo ocupado de cada salida se ve solo con el interruptor
  «Demanda» (apagado por defecto); sin `ocupacion` ni se ofrece. Sin `empresas`, el filtro de empresa lo pone la pantalla; con `estados`, las casillas de estado van a la par de las de empresa; con `extraEnLinea`, lo del slot sigue a los controles en la misma fila. El slot va al final de la fila de controles. `maxAlto` acota la
  grilla cuando hay algo debajo (si no, ocupa el resto de la ventana).
  `fechaYHora` y `reestablecer` pasan a los controles (los boletos: la hora en el selector de la fecha y sin «Reestablecer»).
  Estado en `store.ts`; reglas en `core/salida/calendario`.
-->
<template>
  <div ref="raiz" class="flex flex-col gap-3">
    <div ref="cabecera" class="flex flex-col gap-3">
      <ControlesCalendario :dias="dias" :grilla="grilla" :ocupacion="grilla && ocupacion" :seleccion="grilla && seleccion" :empresas="empresas" :estados="estados" :extra-en-linea="extraEnLinea" :vaciable="vaciable" :fecha-y-hora="fechaYHora" :reestablecer="reestablecer" v-model:sin-fecha="sinFecha" @hoy="irAHoy" @eliminar="emit('eliminar')"
        ><slot /><template v-if="$slots.abajo" #abajo><slot name="abajo" /></template
      ></ControlesCalendario>
      <LeyendaRutas />
      <slot name="bajoLeyenda" />
      <Message v-if="store.error" severity="error" :closable="false">{{ store.error }}</Message>
      <Message v-if="grilla && store.datos?.truncado" severity="warn" :closable="false">Hay más salidas de las que se pueden mostrar: acote el filtro o elija menos días.</Message>
      <RangoHoras v-if="grilla" />
    </div>

    <GrillaCalendario v-if="grilla" ref="grillaRef" :ocupacion="ocupacion" :style="{ '--cal-arriba': `${arriba}px`, '--cal-max': maxAlto }" @abrir="(e, s) => emit('abrir', e, s)" />
  </div>
</template>

<script setup lang="ts">
import { aDia } from '@/core/salida/filtro'
import type { SalidaCalendario } from '@/core/salida/types'
import ControlesCalendario from './ControlesCalendario.vue'
import GrillaCalendario from './GrillaCalendario.vue'
import LeyendaRutas from './LeyendaRutas.vue'
import RangoHoras from './RangoHoras.vue'
import { useCalendarioSalidasStore } from './store'

const props = withDefaults(defineProps<{ grilla?: boolean; seleccion?: boolean; ocupacion?: boolean; empresas?: boolean; estados?: boolean; dias?: boolean; extraEnLinea?: boolean; vaciable?: boolean; fechaYHora?: boolean; reestablecer?: boolean; maxAlto?: string }>(), { vaciable: false, grilla: true, seleccion: false, ocupacion: true, empresas: true, estados: false, dias: true, extraEnLinea: false, fechaYHora: false, reestablecer: true, maxAlto: undefined })
const emit = defineEmits<{ abrir: [evento: MouseEvent, salida: SalidaCalendario]; eliminar: [] }>()
/** Sin fecha (con `vaciable`): cualquier día. */
const sinFecha = defineModel<boolean>('sinFecha', { default: false })

const route = useRoute()
const router = useRouter()
const store = useCalendarioSalidasStore()

const grillaRef = ref<InstanceType<typeof GrillaCalendario> | null>(null)
const raiz = ref<HTMLElement | null>(null)
const cabecera = ref<HTMLElement | null>(null)

/** Distancia de la grilla al borde de arriba de la ventana: la grilla ocupa el resto del alto. */
const arriba = ref(240)
function medir() {
  const el = raiz.value?.querySelector<HTMLElement>('.cal')
  if (el) arriba.value = Math.max(0, Math.round(el.getBoundingClientRect().top + window.scrollY))
}

/** Vuelve a hoy (con los días elegidos) y a la hora actual a la vista. */
function irAHoy() {
  sinFecha.value = false
  const mismoDia = store.fecha === aDia(new Date())
  store.hoy()
  if (mismoDia) grillaRef.value?.centrar({ suave: true })
}

async function cargarYCentrar() {
  await store.cargar()
  // Con los datos pintados (la leyenda cambia el alto de arriba) se mide, y con el alto nuevo aplicado se centra.
  await nextTick()
  medir()
  await nextTick()
  grillaRef.value?.centrar()
}

/** Hasta la primera carga los cambios del filtro no piden nada (la hace `onMounted`). */
let listo = false

/** Con la grilla, los días van alrededor de la fecha y son los que quepan, sin hora exacta (no se ofrece); sin ella, uno. */
function aplicarVista() {
  store.grilla = props.grilla
  store.dias = props.grilla ? 'ajustar' : 1
  if (props.grilla) store.hora = null
}

// Cualquier cambio del filtro vuelve a pedir; uno de los días (la fecha, cuántos, lo que cabe), además, lleva la hora a la vista.
watch(
  () => JSON.stringify({ ...store.filtro, dias: undefined }),
  () => listo && void store.cargar(),
)
watch(
  () => store.columnas.join(),
  () => listo && void cargarYCentrar(),
)
watch(
  () => [store.hora, store.rango],
  () => listo && void nextTick(() => grillaRef.value?.centrar({ suave: true })),
)
watch(
  () => store.fecha,
  (fecha) => void router.replace({ query: { ...route.query, fecha: fecha === aDia(new Date()) ? undefined : fecha } }),
)
// Al volver a mostrar la grilla (otra vista de la pantalla), se mide y la hora queda a la vista.
watch(
  () => props.grilla,
  async (v) => {
    aplicarVista()
    if (!v) return
    await nextTick()
    medir()
    await nextTick()
    grillaRef.value?.centrar()
  },
)

const fechaPedida = () => {
  const f = String(route.query.fecha ?? '')
  return /^\d{4}-\d{2}-\d{2}$/.test(f) ? f : null
}
// Con la página conservada al cambiar la URL (`meta.conservar`), un enlace a otra `?fecha=` lleva a ese día.
watch(fechaPedida, (f) => listo && f && f !== store.fecha && store.irA(f))

/** Lo de arriba de la grilla cambia de alto (filtros abiertos, leyenda): la grilla se ajusta. */
let observador: ResizeObserver | null = null

onMounted(async () => {
  window.addEventListener('resize', medir)
  observador = new ResizeObserver(() => medir())
  if (cabecera.value) observador.observe(cabecera.value)
  store.activar()
  // Las opciones (empresas) cambian el alto de los controles: antes de centrar.
  await store.cargarOpciones()
  const pedida = fechaPedida()
  // Sin `?fecha=`, hoy y la hora actual (aunque la última visita haya quedado en otra fecha).
  store.hoy()
  aplicarVista()
  if (pedida) store.irA(pedida)
  await cargarYCentrar()
  listo = true
})

onBeforeUnmount(() => {
  window.removeEventListener('resize', medir)
  observador?.disconnect()
  store.salirDeSeleccion()
  store.desactivar()
})

defineExpose({ cargar: () => store.cargar() })
</script>
