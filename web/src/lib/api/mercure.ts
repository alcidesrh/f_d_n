/**
 * Tópicos de Mercure (el hub vive en Caddy). Si el hub no está, no pasa nada:
 * quien suscribe también refresca por su cuenta.
 */
import { config } from './config'

export interface OpcionesSuscripcion {
  /** JWT de suscriptor para tópicos privados. */
  token?: string
  alCerrarse?: () => void
}

export function suscribir(topico: string, alCambiar: (datos: unknown) => void, opciones: OpcionesSuscripcion = {}): () => void {
  if (typeof EventSource === 'undefined') return () => {}
  const url = new URL(config.mercureUrl)
  url.searchParams.append('topic', topico)
  if (opciones.token) url.searchParams.append('authorization', opciones.token)
  let fuente: EventSource | null = null
  try {
    fuente = new EventSource(url.toString())
    fuente.onerror = () => {
      if (fuente?.readyState === EventSource.CLOSED) opciones.alCerrarse?.()
    }
    fuente.onmessage = (evento) => {
      let datos: unknown = evento.data
      try {
        datos = JSON.parse(evento.data)
      } catch {
        /* texto plano */
      }
      alCambiar(datos)
    }
  } catch {
    fuente = null
  }
  return () => fuente?.close()
}
