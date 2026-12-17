/**
 * Mandar un archivo hecho por la app (un reporte en PDF) a conversaciones del
 * chat, con una nota. El archivo se sube una vez por conversación: cada
 * mensaje se queda con el suyo.
 */
import type { Destinos } from '#lib/dominio/chat/tipos.ts'
import { subirArchivo } from './api.ts'
import { chat } from './estado.svelte.ts'

/** Las conversaciones de unos destinos: los grupos tal cual, las personas por su directo (se crea si falta). */
export async function canalesDe(d: Destinos): Promise<number[]> {
  const directos = []
  for (const u of d.usuarios) directos.push(await chat.directo(u))
  return [...new Set([...d.canales, ...directos])]
}

export async function enviarArchivo(canales: readonly number[], archivo: Blob, nombre: string, nota = ''): Promise<void> {
  for (const canal of canales) {
    const subido = await subirArchivo(archivo, nombre)
    await chat.enviar(canal, { texto: nota, archivos: [subido.id] })
  }
}
