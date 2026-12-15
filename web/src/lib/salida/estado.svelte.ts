/**
 * Lo que comparten la lista y el calendario de salidas: el día, cuántos días,
 * los estados, las empresas, la ruta fijada y la hora. Vive mientras dura la
 * visita, así que pasar de una vista a la otra no pierde el filtro. Cómo se
 * ve lo ocupado se recuerda por usuario. Las opciones (empresas, buses,
 * permisos) se piden una vez.
 */
import { ESTADOS_CALENDARIO, type Dias, type ModoOcupacion, type RangoHoras, ventana, ventanaCentrada } from '#lib/dominio/salida/calendario.ts'
import { aDia, filtroInicial, type FiltroSalidas } from '#lib/dominio/salida/filtro.ts'
import type { EstadoSalida, OpcionesSalidas } from '#lib/dominio/salida/types.ts'
import { sesion } from '#lib/estado/sesion.svelte.ts'
import { fetchOpciones } from './api.ts'

interface Preferencias {
  verOcupacion: boolean
  modo: ModoOcupacion
}
const clave = () => `fdn:salidas.preferencias:${sesion.user ?? ''}`
function leer(): Preferencias {
  try {
    const p = JSON.parse(localStorage.getItem(clave()) ?? '{}')
    return { verOcupacion: p.verOcupacion === true, modo: p.modo === 'porciento' ? 'porciento' : 'asientos' }
  } catch {
    return { verOcupacion: false, modo: 'asientos' }
  }
}

class EstadoSalidas {
  fecha = $state(aDia(new Date()))
  dias = $state<Dias>(1)
  /** Cuántos días caben a lo ancho del calendario (impar); lo mide la grilla. */
  caben = $state(1)
  estados = $state<EstadoSalida[]>([...ESTADOS_CALENDARIO])
  empresas = $state<number[]>([])
  /** La ruta fijada en la leyenda del calendario: filtra las dos vistas. */
  ruta = $state<number | null>(null)
  /** Solo las salidas a esta hora exacta (`HH:MM`). */
  hora = $state<string | null>(null)
  /** Solo las de este rango de horas, en el calendario. */
  rango = $state<RangoHoras | null>(null)
  /** La lista sin día: las de cualquier día, de la más próxima a la más lejana. */
  sinFecha = $state(false)
  opciones = $state.raw<OpcionesSalidas | null>(null)
  /** Por usuario, ya leídas del almacenamiento. */
  #pref = $state<Record<string, Preferencias>>({})

  get verOcupacion() {
    return this.#preferencias().verOcupacion
  }
  set verOcupacion(v: boolean) {
    this.#guardar({ ...this.#preferencias(), verOcupacion: v })
  }
  get modo() {
    return this.#preferencias().modo
  }
  set modo(v: ModoOcupacion) {
    this.#guardar({ ...this.#preferencias(), modo: v })
  }
  #preferencias(): Preferencias {
    return this.#pref[sesion.user ?? ''] ?? leer()
  }
  #guardar(p: Preferencias) {
    this.#pref = { ...this.#pref, [sesion.user ?? '']: p }
    try {
      localStorage.setItem(clave(), JSON.stringify(p))
    } catch {
      // Sin almacenamiento: dura la visita.
    }
  }

  /** Los días a la vista. En el calendario, con el día elegido en medio; en la lista, desde él. */
  columnas(calendario: boolean): string[] {
    const n = this.dias === 'ajustar' ? (calendario ? this.caben : 1) : this.dias
    return calendario ? ventanaCentrada(this.fecha, n) : ventana(this.fecha, n)
  }

  /** El filtro de la lista: lo mismo que el calendario, o sin día. */
  filtroLista(pagina: number, porPagina: number): FiltroSalidas {
    const base = { ...filtroInicial(), estados: this.estados, empresas: this.empresas, ruta: this.ruta, pagina, porPagina }
    if (this.sinFecha) return base
    const dias = this.columnas(false)
    return { ...base, desde: dias[0] ?? null, hasta: dias[dias.length - 1] ?? null, hora: this.hora, orden: 'fecha', direccion: 'asc' }
  }

  hoy() {
    this.fecha = aDia(new Date())
  }

  async cargarOpciones() {
    if (this.opciones) return
    try {
      this.opciones = await fetchOpciones()
    } catch {
      // Sin opciones se ve igual: faltan los nombres de empresa y los permisos para cambiar.
    }
  }
}

export const salidas = new EstadoSalidas()
