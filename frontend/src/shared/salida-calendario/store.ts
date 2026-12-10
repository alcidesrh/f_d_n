/**
 * Estado del calendario de salidas: el filtro (la fecha, cuántos días, la
 * empresa y una hora exacta), cómo se muestra lo ocupado, las salidas de la
 * ventana, la ruta resaltada (la fijada en la leyenda filtra la grilla y
 * «Todas»), las salidas seleccionadas (para eliminarlas) y el reloj del
 * «ahora». Con la grilla a la vista (`grilla`) los días van alrededor de la
 * fecha (ella en medio) y «ajustar» son los que quepan (`caben`, lo mide la
 * grilla); si no, de la fecha en adelante. Se recuerdan por usuario si se ve
 * lo ocupado (apagado por defecto) y cómo; los días vuelven al valor de cada vista en cada visita. La lógica
 * pura está en `core/salida/calendario`.
 */
import { defineStore } from 'pinia'
import { computed, ref, shallowRef, watch } from 'vue'
import { fetchCalendario, fetchOpciones } from '@/core/salida/api'
import { aQueryCalendario, type Dias, ESTADOS_CALENDARIO, desplazar, enRango, filasPorHora, horaMinuto, indicesDeRango, leyenda, type ModoOcupacion, muescasDe, type RangoHoras, ventana, ventanaCentrada } from '@/core/salida/calendario'
import { aDia } from '@/core/salida/filtro'
import type { Calendario, OpcionesSalidas } from '@/core/salida/types'

/** Cada cuánto se refrescan las salidas (ocupación, estados) mientras la pantalla está abierta. */
const REFRESCO_MS = 60_000

const mensaje = (e: unknown) => (e instanceof Error ? e.message : String(e))

export const useCalendarioSalidasStore = defineStore(
  'calendario-salidas',
  () => {
    const fecha = ref(aDia(new Date()))
    /** Solo las salidas a esta hora exacta (`HH:MM`), en todos los días; null = todas. */
    const hora = ref<string | null>(null)
    /** Solo las de este rango de horas (la línea de tiempo sobre la grilla; filtra solo con ella a la vista); null = todo el día. */
    const rango = ref<RangoHoras | null>(null)
    const dias = ref<Dias>(1)
    /** La grilla a la vista: los días van alrededor de la fecha y son los que caben («ajustar»). */
    const grilla = ref(false)
    /** Cuántos días caben a lo ancho de la grilla (impar). */
    const caben = ref(1)
    const empresa = ref<number | null>(null)
    /** Lo ocupado en la grilla (relleno, número y totales del día): apagado por defecto, con el interruptor «Ocupación». */
    const verOcupacion = ref(false)
    const modo = ref<ModoOcupacion>('asientos')

    const opciones = shallowRef<OpcionesSalidas | null>(null)
    const datos = shallowRef<Calendario | null>(null)
    const cargando = ref(false)
    const error = ref('')
    /** Ruta resaltada al pasar sobre la leyenda: las demás salidas se atenúan. */
    const resaltada = ref<number | null>(null)
    /** Ruta fijada al pulsarla en la leyenda: su resaltado no cambia hasta que se vuelva a pulsar. */
    const fijada = ref<number | null>(null)
    /** Lo que se muestra: la ruta fijada manda sobre el paso del puntero. */
    const resaltadaEfectiva = computed(() => fijada.value ?? resaltada.value)
    const ahora = ref(new Date())

    /** Modo selección: pulsar una ficha la marca en vez de abrir sus acciones. */
    const seleccionando = ref(false)
    const seleccion = ref<ReadonlySet<number>>(new Set())

    /** Los días de la ventana (`AAAA-MM-DD`): en la grilla, con la fecha en medio; si no, desde ella. */
    const columnas = computed(() => {
      const n = dias.value === 'ajustar' ? (grilla.value ? caben.value : 1) : dias.value
      return grilla.value ? ventanaCentrada(fecha.value, n) : ventana(fecha.value, n)
    })
    const filtro = computed(() => ({ dias: columnas.value, estados: ESTADOS_CALENDARIO, empresa: empresa.value, ruta: null, bus: null }))
    /** Las salidas recibidas son de la ventana pedida; si se cambió el filtro y aún no llega lo nuevo, se muestran igual. */
    /** Las recibidas, a la hora filtrada si la hay y, en la grilla, en el rango de horas. */
    const items = computed(() => {
      const todas = datos.value?.items ?? []
      const r = grilla.value ? rango.value : null
      if (!hora.value && !r) return todas
      return todas.filter((s) => {
        const h = horaMinuto(s.fecha)
        return (!hora.value || h === hora.value) && enRango(h, r)
      })
    })
    /** Las muescas del rango de horas: las horas de las salidas a la vista (con la ruta fijada, las suyas), sin el rango ni la hora exacta. */
    const muescas = computed(() => {
      const todas = datos.value?.items ?? []
      return muescasDe(fijada.value === null ? todas : todas.filter((s) => s.rutaId === fijada.value), columnas.value)
    })
    /** Las filas de la grilla: con una ruta fijada en la leyenda, solo sus salidas (y sus horas). */
    const filas = computed(() => filasPorHora(fijada.value === null ? items.value : items.value.filter((s) => s.rutaId === fijada.value), columnas.value))
    const rutas = computed(() => leyenda(items.value, datos.value?.rutas ?? []))
    const rutaPorId = computed(() => new Map((datos.value?.rutas ?? []).map((r) => [r.id, r])))
    const empresas = computed(() => new Map((opciones.value?.empresas ?? []).map((e) => [e.id, e.nombre])))
    /** El color de cada empresa (`Empresa.color`): tiñe el fondo de sus fichas. */
    const coloresEmpresa = computed(() => new Map((opciones.value?.empresas ?? []).map((e) => [e.id, e.color])))
    const busPorId = computed(() => new Map((opciones.value?.buses ?? []).map((b) => [b.id, b])))
    /** Las salidas que se ven en la grilla (las de los días de la ventana y la ruta fijada). */
    const visibles = computed(() => filas.value.flatMap((f) => [...f.celdas.values()].flat()))
    /** Lo que marca «Todas»: las visibles (con una ruta fijada en la leyenda, ya solo las de esa ruta). */
    const seleccionables = visibles

    // La ruta fijada que se queda sin salidas (otra empresa, hora o días) sale de la leyenda: se suelta, para no seguir filtrando sin verse.
    watch(rutas, (r) => {
      if (fijada.value !== null && datos.value && !r.some((e) => e.ruta.id === fijada.value)) fijada.value = null
    })

    // Un rango en el que ya no cae ninguna salida (otros días, empresa o ruta) se suelta: filtraría todo sin que se vea por qué.
    watch(muescas, (m) => {
      if (rango.value && datos.value && !indicesDeRango(m, rango.value)) rango.value = null
    })

    // Lo seleccionado que deja de verse (otra ventana u hora, eliminado) deja de estarlo: no se borra lo que no se ve.
    watch(visibles, (v) => {
      const ids = new Set(v.map((s) => s.id))
      if ([...seleccion.value].some((id) => !ids.has(id))) seleccion.value = new Set([...seleccion.value].filter((id) => ids.has(id)))
    })

    let pedido = 0
    async function cargar(silencioso = false) {
      const n = ++pedido
      if (!silencioso) cargando.value = true
      error.value = ''
      try {
        const d = await fetchCalendario(aQueryCalendario(filtro.value), silencioso)
        if (n === pedido) datos.value = d
      } catch (e) {
        if (n === pedido && !silencioso) error.value = mensaje(e)
      } finally {
        if (n === pedido) cargando.value = false
      }
    }

    async function cargarOpciones() {
      if (opciones.value) return
      try {
        opciones.value = await fetchOpciones()
      } catch {
        // Sin opciones el calendario funciona igual: solo faltan nombres de empresa y bus.
      }
    }

    function irA(dia: string) {
      fecha.value = dia
    }
    /** Vuelve al día actual. */
    const hoy = () => irA(aDia(new Date()))
    /** Pasa al día anterior (-1) o al siguiente (1); los días a la vista se corren uno. */
    const mover = (sentido: -1 | 1) => irA(desplazar(fecha.value, sentido))

    function alternarSeleccion(id: number) {
      const s = new Set(seleccion.value)
      if (!s.delete(id)) s.add(id)
      seleccion.value = s
    }
    const todasMarcadas = computed(() => seleccionando.value && seleccionables.value.length > 0 && seleccionables.value.every((s) => seleccion.value.has(s.id)))
    /** Marca las que cumplen el filtro (`seleccionables`), o las desmarca si ya lo estaban. */
    function seleccionarTodas() {
      const ids = seleccionables.value.map((s) => s.id)
      const s = new Set(seleccion.value)
      if (todasMarcadas.value) ids.forEach((id) => s.delete(id))
      else ids.forEach((id) => s.add(id))
      seleccionando.value = true
      seleccion.value = s
    }
    function salirDeSeleccion() {
      seleccionando.value = false
      seleccion.value = new Set()
    }

    let reloj: ReturnType<typeof setInterval> | null = null
    let refresco: ReturnType<typeof setInterval> | null = null
    /** Mientras la pantalla está abierta: el ahora avanza cada 30 s y las salidas se refrescan cada minuto. */
    function activar() {
      desactivar()
      ahora.value = new Date()
      reloj = setInterval(() => (ahora.value = new Date()), 30_000)
      refresco = setInterval(() => document.visibilityState === 'visible' && void cargar(true), REFRESCO_MS)
    }
    function desactivar() {
      if (reloj) clearInterval(reloj)
      if (refresco) clearInterval(refresco)
      reloj = refresco = null
    }

    return {
      fecha,
      hora,
      rango,
      dias,
      grilla,
      caben,
      empresa,
      modo,
      verOcupacion,
      seleccionando,
      seleccion,
      opciones,
      datos,
      cargando,
      error,
      resaltada,
      fijada,
      resaltadaEfectiva,
      ahora,
      filtro,
      columnas,
      muescas,
      filas,
      rutas,
      rutaPorId,
      empresas,
      coloresEmpresa,
      busPorId,
      visibles,
      seleccionables,
      todasMarcadas,
      cargar,
      cargarOpciones,
      irA,
      hoy,
      mover,
      alternarSeleccion,
      seleccionarTodas,
      salirDeSeleccion,
      activar,
      desactivar,
    }
  },
  { persist: { pick: ['modo', 'verOcupacion'] } },
)
