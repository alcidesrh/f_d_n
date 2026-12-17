/**
 * Edición del manual de uso (ADR-083): el índice completo (borradores
 * incluidos) y la biblioteca de archivos. Cada escritura aplica el índice
 * que responde el servidor; reordenar se ve al instante y se deshace si el
 * servidor lo rechaza.
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import * as api from '@/core/manual/api'
import { aplicarFilas, construirArbol } from '@/core/manual/reglas'
import type { EntradaDetalle, EntradaIndice, Recurso, TipoEntrada } from '@/core/manual/tipos'
import { notify } from '@/core/notify'
import { toTree, type OutlineRow } from '@/core/outline/outline'

const mensaje = (e: unknown, otro: string) => (e instanceof Error && e.message ? e.message : otro)

export const useManualEditorStore = defineStore('manual-editor', () => {
  const entradas = ref<EntradaIndice[]>([])
  const arbol = computed(() => construirArbol(entradas.value))
  const cargando = ref(false)
  const error = ref('')
  const recursos = ref<Recurso[]>([])

  /** Solo se aplica el índice de la última lectura o escritura. */
  let turno = 0

  async function cargar() {
    const suyo = ++turno
    cargando.value = true
    error.value = ''
    try {
      const r = await api.fetchIndice(true)
      if (suyo === turno) entradas.value = r.entradas
    } catch (e) {
      error.value = mensaje(e, 'No se pudo cargar el manual.')
    } finally {
      cargando.value = false
    }
  }

  /** Corre una escritura que responde el índice; el resultado, o null si falló (ya avisado). */
  async function escribir<T extends { entradas: EntradaIndice[] }>(
    operacion: () => Promise<T>,
  ): Promise<T | null> {
    const suyo = ++turno
    try {
      const r = await operacion()
      if (suyo === turno) entradas.value = r.entradas
      return r
    } catch (e) {
      notify.error(mensaje(e, 'No se pudo guardar.'))
      return null
    }
  }

  const crear = async (
    tipo: TipoEntrada,
    padre: number | null,
    titulo: string,
  ): Promise<EntradaDetalle | null> =>
    (await escribir(() => api.crearEntrada({ tipo, padre, titulo })))?.entrada ?? null

  const guardar = async (id: number, cambios: api.CambiosEntrada): Promise<EntradaDetalle | null> =>
    (await escribir(() => api.guardarEntrada(id, cambios)))?.entrada ?? null

  const publicar = (id: number, visible: boolean) => escribir(() => api.publicar(id, visible))

  const eliminar = async (id: number): Promise<boolean> =>
    (await escribir(() => api.eliminarEntrada(id))) !== null

  /** Nuevo orden desde el editor del índice: se ve al instante. */
  async function ordenar(filas: OutlineRow[]) {
    const antes = entradas.value
    entradas.value = aplicarFilas(antes, filas)
    if (!(await escribir(() => api.ordenar(toTree(filas))))) {
      entradas.value = antes
      await cargar()
    }
  }

  async function cargarRecursos() {
    try {
      recursos.value = (await api.fetchRecursos()).recursos
    } catch (e) {
      notify.error(mensaje(e, 'No se pudo cargar la biblioteca.'))
    }
  }

  /** Sube y suma a la biblioteca; el recurso nuevo o null si falló (ya avisado). */
  async function subir(
    archivo: File,
    alAvanzar?: (fraccion: number) => void,
  ): Promise<Recurso | null> {
    try {
      const r = await api.subirRecurso(archivo, alAvanzar)
      recursos.value = [{ ...r, usos: [] }, ...recursos.value.filter((x) => x.id !== r.id)]
      return r
    } catch (e) {
      notify.error(`${archivo.name}: ${mensaje(e, 'no se pudo subir.')}`)
      return null
    }
  }

  async function eliminarRecurso(id: number) {
    try {
      recursos.value = (await api.eliminarRecurso(id)).recursos
    } catch (e) {
      notify.error(mensaje(e, 'No se pudo eliminar el archivo.'))
    }
  }

  return {
    entradas,
    arbol,
    cargando,
    error,
    recursos,
    cargar,
    crear,
    guardar,
    publicar,
    eliminar,
    ordenar,
    cargarRecursos,
    subir,
    eliminarRecurso,
  }
})
