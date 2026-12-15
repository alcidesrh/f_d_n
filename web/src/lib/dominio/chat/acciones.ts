/** Lo que se puede hacer con un mensaje, según quién lo escribió y el canal. */
import type { Canal, Mensaje } from './tipos.ts'

export type AccionMensaje = 'responder' | 'privado' | 'reenviar' | 'editar' | 'copiar' | 'citado' | 'eliminar'

export interface OpcionMensaje {
  accion: AccionMensaje
  etiqueta: string
  icono: string
  peligro?: boolean
}

/**
 * - Responder y editar, solo donde se puede escribir; editar, solo lo propio.
 * - En un grupo, a lo ajeno se le responde en privado (por un directo con su autor).
 * - Los avisos del sistema no se reenvían.
 * - Elimina su autor, quien administra el grupo o un administrador del sistema.
 */
export function accionesMensaje(m: Mensaje, canal: Pick<Canal, 'tipo' | 'puedeEscribir' | 'administro'> | null, yo: number | null, esAdminSistema: boolean): OpcionMensaje[] {
  if (m.eliminado) return []
  const mio = m.autor !== null && m.autor.id === yo
  const escribe = canal?.puedeEscribir ?? false
  const sistema = canal?.tipo === 'sistema'
  const lista: OpcionMensaje[] = []
  if (escribe) lista.push({ accion: 'responder', etiqueta: 'Responder', icono: 'reply' })
  if (canal?.tipo === 'grupo' && m.autor && !mio) lista.push({ accion: 'privado', etiqueta: 'Responder en privado', icono: 'lock-outline' })
  if (!sistema) lista.push({ accion: 'reenviar', etiqueta: 'Reenviar', icono: 'forward' })
  if (mio && escribe) lista.push({ accion: 'editar', etiqueta: 'Editar', icono: 'edit-outline' })
  if (m.texto) lista.push({ accion: 'copiar', etiqueta: 'Copiar el texto', icono: 'content-copy-outline' })
  if (m.respuesta) lista.push({ accion: 'citado', etiqueta: m.editado ? 'Ver el original' : 'Ver el mensaje citado', icono: 'format-quote-outline' })
  if (esAdminSistema || (m.autor && (mio || canal?.administro))) lista.push({ accion: 'eliminar', etiqueta: 'Eliminar', icono: 'delete-outline', peligro: true })
  return lista
}

/** Qué dice la confirmación de eliminar. */
export function avisoEliminar(m: Mensaje, canal: Pick<Canal, 'tipo'> | null, yo: number | null): string {
  if (canal?.tipo === 'sistema') return 'Se eliminará este aviso.'
  if (m.autor?.id === yo) return 'Se eliminará para todos los de la conversación.'
  return `Se eliminará el mensaje de ${m.autor?.nombre ?? 'otro miembro'} para todos los del grupo.`
}

/** El subtítulo de la cabecera de una conversación. */
export function subtituloCanal(c: Canal, enLinea: (id: number) => boolean): string {
  if (c.tipo === 'sistema') return 'Avisos automáticos del sistema'
  if (c.tipo === 'directo') {
    if (!c.contacto) return ''
    const lugar = c.contacto.lugar ? `, ${c.contacto.lugar}` : ''
    return `${enLinea(c.contacto.id) ? 'En línea' : 'Desconectado'}${lugar}`
  }
  const n = c.miembros.length
  const conectados = c.miembros.filter((x) => enLinea(x.id)).length
  const dirigido = c.modo === 'dirigido' ? ', solo algunos escriben' : ''
  return `${n} ${n === 1 ? 'miembro' : 'miembros'}${conectados ? `, ${conectados} en línea` : ''}${dirigido}`
}
