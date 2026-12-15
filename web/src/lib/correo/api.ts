/** Transporte del correo de la empresa (`/api/correo/*`). */
import { config } from '#lib/api/config.ts'
import { http, request, subir } from '#lib/api/http.ts'
import { consulta } from '#lib/dominio/correo/modelo.ts'
import type { Accion, Adjunto, Contacto, Correo, Estado, Filtros, ModoRespuesta, Redaccion, Resumen, Vista } from '#lib/dominio/correo/tipos.ts'

const BASE = '/correo'
const fondo = { silent: true } as const

export const fetchEstado = (silencioso = false) => http.get<Estado>(BASE, silencioso ? fondo : undefined)

export const fetchCorreos = (vista: Vista, filtros: Filtros, antes?: number, silencioso = false) =>
  http.get<{ correos: Resumen[]; mas: boolean }>(`${BASE}/correos?${consulta(vista, filtros, antes)}`, silencioso ? fondo : undefined)

/** El correo completo; `leer` además lo marca leído. */
export const fetchCorreo = (id: number, leer = false) => http.get<Correo>(`${BASE}/correos/${id}${leer ? '?leer=1' : ''}`, fondo)

export const aplicar = (ids: number[], accion: Accion) => http.post<{ n: number }>(`${BASE}/correos/acciones`, { ids, accion }, fondo)
export const vaciarPapelera = () => http.post<{ n: number }>(`${BASE}/papelera/vaciar`, {})
export const reintentar = (id: number) => http.post<Correo>(`${BASE}/correos/${id}/reintentar`, {})

export const fetchContactos = (q: string) => http.get<Contacto[]>(`${BASE}/contactos?q=${encodeURIComponent(q)}`, fondo)

/** Borrador nuevo; con `origen` y `modo`, la respuesta o el reenvío ya armado. */
export const crearBorrador = (datos: Partial<Redaccion> & { origen?: number; modo?: ModoRespuesta } = {}) => http.post<Correo>(`${BASE}/borradores`, datos, fondo)
export const guardarBorrador = (id: number, datos: Partial<Redaccion>) => http.put<{ id: number; fecha: string }>(`${BASE}/borradores/${id}`, datos, fondo)
export const descartarBorrador = (id: number) => http.delete(`${BASE}/borradores/${id}`, fondo)
export const enviarBorrador = (id: number, datos: Partial<Redaccion>) => http.post<Correo>(`${BASE}/borradores/${id}/enviar`, datos)
export const quitarAdjunto = (borrador: number, adjunto: number) => http.delete(`${BASE}/borradores/${borrador}/adjuntos/${adjunto}`, fondo)

/** Guarda lo último aunque la página se esté cerrando (`keepalive`). */
export const guardarAlSalir = (id: number, datos: Partial<Redaccion>) =>
  request(`${BASE}/borradores/${id}`, { method: 'PUT', body: datos, keepalive: true, silent: true, skipUnauthorized: true }).catch(() => undefined)

/** URL absoluta de un adjunto (las de la API son relativas y firmadas). */
export const urlAdjunto = (a: Adjunto, descargar = false) => `${config.restUrl}${a.url}${descargar ? '&descargar=1' : ''}`

/** El HTML con las URL de las imágenes incrustadas completas. */
export const htmlConBase = (html: string) => html.replaceAll('{api}', config.restUrl)

/** Sube un archivo al borrador con su avance de 0 a 1. */
export const subirAdjunto = (borrador: number, archivo: File, alAvanzar?: (fraccion: number) => void) =>
  subir<Adjunto>(`${BASE}/borradores/${borrador}/adjuntos`, archivo, archivo.name, alAvanzar)
