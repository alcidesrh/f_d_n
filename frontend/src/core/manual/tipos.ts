/**
 * Manual de uso (ADR-083): un árbol de temas cuyas hojas son tutoriales. El
 * contenido de un tutorial es una lista de bloques que la plantilla
 * (`features/manual/ManualBloques.vue`) pinta en orden. Espejo de
 * `App\Manual` en el backend.
 */

export type TipoEntrada = 'tema' | 'tutorial'
export type TipoRecurso = 'imagen' | 'video' | 'documento'
export type TonoAviso = 'info' | 'consejo' | 'advertencia'

/** Fila del índice: el árbol llega plano (`padre` + `posicion`). */
export interface EntradaIndice {
  id: number
  padre: number | null
  tipo: TipoEntrada
  titulo: string
  icono: string | null
  resumen: string | null
  /** Falso: borrador, solo lo ve quien edita (y todo lo que cuelga de él). */
  visible: boolean
  posicion: number
}

export type Bloque =
  | { tipo: 'texto'; texto: string }
  | { tipo: 'titulo'; texto: string }
  | { tipo: 'aviso'; tono: TonoAviso; texto: string }
  | { tipo: 'imagen' | 'video' | 'documento'; recurso: number | null; pie: string | null }

export type TipoBloque = Bloque['tipo']
export type BloqueArchivo = Extract<Bloque, { recurso: number | null }>

/** Archivo de la biblioteca, con su URL firmada (relativa a la API). */
export interface Recurso {
  id: number
  tipo: TipoRecurso
  nombre: string
  mime: string
  tamano: number
  ancho: number | null
  alto: number | null
  creadoEn: string
  url: string
  /** Solo en la biblioteca: los tutoriales que lo usan. */
  usos?: { id: number; titulo: string }[]
}

export interface EntradaDetalle extends EntradaIndice {
  bloques: Bloque[]
  /** Los archivos que muestran los bloques, por id. */
  recursos: Record<string, Recurso>
  actualizadoEn: string
  actualizadoPor: string | null
}

export interface Indice {
  puedeEditar: boolean
  entradas: EntradaIndice[]
}

/** Nodo del árbol armado en el navegador (`construirArbol`). */
export interface NodoManual {
  entrada: EntradaIndice
  hijos: NodoManual[]
  nivel: number
}
