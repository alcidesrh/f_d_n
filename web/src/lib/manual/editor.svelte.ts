/**
 * Edición del manual de uso (ADR-083): el índice completo (borradores
 * incluidos) y la biblioteca de archivos. Cada escritura aplica el índice
 * que responde el servidor; reordenar se ve al instante y se deshace si el
 * servidor lo rechaza.
 */
import { textoDeError } from '#lib/api/http.ts'
import { toTree, type OutlineRow } from '#lib/dominio/esquema/outline.ts'
import { aplicarFilas, construirArbol } from '#lib/dominio/manual/reglas.ts'
import type { EntradaDetalle, EntradaIndice, Recurso, TipoEntrada } from '#lib/dominio/manual/tipos.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import * as api from './api.ts'

class EditorManual {
  entradas = $state.raw<EntradaIndice[]>([])
  arbol = $derived(construirArbol(this.entradas))
  porId = $derived(new Map(this.entradas.map((e) => [e.id, e])))
  cargando = $state(false)
  error = $state('')
  recursos = $state.raw<Recurso[]>([])

  /** Solo se aplica el índice de la última lectura o escritura. */
  #turno = 0

  async cargar() {
    const suyo = ++this.#turno
    this.cargando = true
    this.error = ''
    try {
      const r = await api.fetchIndice(true)
      if (suyo === this.#turno) this.entradas = r.entradas
    } catch (e) {
      this.error = textoDeError(e)
    } finally {
      this.cargando = false
    }
  }

  /** Corre una escritura que responde el índice; el resultado, o null si falló (ya avisado). */
  async #escribir<T extends { entradas: EntradaIndice[] }>(operacion: () => Promise<T>): Promise<T | null> {
    const suyo = ++this.#turno
    try {
      const r = await operacion()
      if (suyo === this.#turno) this.entradas = r.entradas
      return r
    } catch (e) {
      avisos.error(textoDeError(e))
      return null
    }
  }

  crear = async (tipo: TipoEntrada, padre: number | null, titulo: string): Promise<EntradaDetalle | null> =>
    (await this.#escribir(() => api.crearEntrada({ tipo, padre, titulo })))?.entrada ?? null

  guardar = async (id: number, cambios: api.CambiosEntrada): Promise<EntradaDetalle | null> =>
    (await this.#escribir(() => api.guardarEntrada(id, cambios)))?.entrada ?? null

  publicar = (id: number, visible: boolean) => this.#escribir(() => api.publicar(id, visible))

  eliminar = async (id: number): Promise<boolean> => (await this.#escribir(() => api.eliminarEntrada(id))) !== null

  /** Nuevo orden desde el editor del índice: se ve al instante. */
  ordenar = async (filas: OutlineRow[]) => {
    const antes = this.entradas
    this.entradas = aplicarFilas(antes, filas)
    if (!(await this.#escribir(() => api.ordenar(toTree(filas))))) {
      this.entradas = antes
      await this.cargar()
    }
  }

  async cargarRecursos() {
    try {
      this.recursos = (await api.fetchRecursos()).recursos
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }

  /** Sube y suma a la biblioteca; el recurso nuevo o null si falló (ya avisado). */
  async subir(archivo: File, alAvanzar?: (fraccion: number) => void): Promise<Recurso | null> {
    try {
      const r = await api.subirRecurso(archivo, alAvanzar)
      this.recursos = [{ ...r, usos: [] }, ...this.recursos.filter((x) => x.id !== r.id)]
      return r
    } catch (e) {
      avisos.error(`${archivo.name}: ${textoDeError(e)}`)
      return null
    }
  }

  async eliminarRecurso(id: number) {
    try {
      this.recursos = (await api.eliminarRecurso(id)).recursos
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }
}

export const editorManual = new EditorManual()
