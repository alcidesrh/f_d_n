/**
 * Cliente REST del backend (API Platform + controladores propios).
 *
 * - `Accept: application/ld+json`: sin él API Platform responde 406.
 * - Lleva el Bearer de la sesión; un 401 avisa a quien registró `alNoAutorizado`
 *   (salvo `skipUnauthorized`: en el login un 401 son credenciales inválidas).
 * - `silent`: petición de fondo; la bitácora de actividad la cuenta como sondeo.
 *
 * No depende de Svelte: la sesión se conecta con `conectarSesion`.
 */
import { config } from './config'

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly body: unknown,
    message: string,
  ) {
    super(message)
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  headers?: Record<string, string>
  silent?: boolean
  skipUnauthorized?: boolean
  keepalive?: boolean
  signal?: AbortSignal
}

let leerToken: () => string | null = () => null
let alNoAutorizado: () => void = () => {}
const enCurso = new Set<symbol>()
const oyentesCarga = new Set<(cargando: boolean) => void>()

export function conectarSesion(token: () => string | null, noAutorizado: () => void): void {
  leerToken = token
  alNoAutorizado = noAutorizado
}

/** Para la barra de carga del shell: cambia al empezar la primera petición visible y al terminar la última. */
export function alCambiarCarga(oyente: (cargando: boolean) => void): () => void {
  oyentesCarga.add(oyente)
  return () => oyentesCarga.delete(oyente)
}

function marcar(id: symbol, activa: boolean) {
  const antes = enCurso.size > 0
  if (activa) enCurso.add(id)
  else enCurso.delete(id)
  const ahora = enCurso.size > 0
  if (antes !== ahora) oyentesCarga.forEach((o) => o(ahora))
}

function parse(text: string): unknown {
  if (!text) return null
  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

/** Mensaje legible de un error de API Platform o de un controlador propio. */
export function mensajeDeError(body: unknown, status: number): string {
  if (typeof body === 'string' && body && !body.startsWith('<')) return body
  const r = (body ?? {}) as Record<string, unknown>
  const m = r.detail ?? r['hydra:description'] ?? r.description ?? r.message ?? r.error
  if (typeof m === 'string' && m) return m
  if (status === 0) return 'Sin conexión con el servidor.'
  if (status === 403) return 'No tienes permiso para esto.'
  if (status >= 500) return 'El servidor tuvo un problema. Intenta de nuevo en un momento.'
  return `El servidor respondió ${status}.`
}

/** Texto de cualquier error, para mostrarlo tal cual. */
export function textoDeError(e: unknown): string {
  if (e instanceof HttpError) return e.message
  if (e instanceof Error) return e.message === 'Failed to fetch' ? 'Sin conexión con el servidor.' : e.message
  return 'Algo salió mal.'
}

export function cabeceras(extra: Record<string, string> = {}): Record<string, string> {
  const token = leerToken()
  return { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...extra }
}

export async function request<T = unknown>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', body } = options
  const id = Symbol(path)
  if (!options.silent) marcar(id, true)
  try {
    const response = await fetch(`${config.restUrl}${path}`, {
      method,
      headers: cabeceras({
        Accept: 'application/ld+json',
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(options.silent ? { 'X-Actividad': 'sondeo' } : {}),
        ...options.headers,
      }),
      body: body !== undefined ? JSON.stringify(body) : undefined,
      keepalive: options.keepalive,
      signal: options.signal,
    })
    const data = parse(await response.text())
    if (response.status === 401 && !options.skipUnauthorized) alNoAutorizado()
    if (!response.ok) throw new HttpError(response.status, data, mensajeDeError(data, response.status))
    return data as T
  } finally {
    if (!options.silent) marcar(id, false)
  }
}

/** Un archivo protegido (PDF del boleto, de la venta…) como `Blob`: lleva el Bearer, por eso no es un enlace. */
export async function blob(path: string): Promise<Blob> {
  const res = await fetch(`${config.restUrl}${path}`, { headers: cabeceras() })
  if (res.status === 401) alNoAutorizado()
  if (!res.ok) {
    const cuerpo = parse(await res.text())
    throw new HttpError(res.status, cuerpo, mensajeDeError(cuerpo, res.status))
  }
  return res.blob()
}

/**
 * Sube un archivo (multipart, campo `campo`) con avance 0–1. Va por XHR porque
 * `fetch` no informa el progreso de la subida.
 */
export function subir<T>(path: string, archivo: Blob, nombre: string, alAvanzar?: (fraccion: number) => void, campo = 'archivo'): Promise<T> {
  return new Promise((resolver, rechazar) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', `${config.restUrl}${path}`)
    xhr.setRequestHeader('Accept', 'application/json')
    const token = leerToken()
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`)
    xhr.upload.onprogress = (e) => e.lengthComputable && alAvanzar?.(e.loaded / e.total)
    xhr.onload = () => {
      const cuerpo = parse(xhr.responseText)
      if (xhr.status >= 200 && xhr.status < 300) return resolver(cuerpo as T)
      if (xhr.status === 401) alNoAutorizado()
      const mensaje = xhr.status === 413 ? 'El archivo es demasiado grande.' : mensajeDeError(cuerpo, xhr.status)
      rechazar(new HttpError(xhr.status, cuerpo, mensaje))
    }
    xhr.onerror = () => rechazar(new Error('No se pudo subir el archivo: revisa la conexión.'))
    const datos = new FormData()
    datos.append(campo, archivo, nombre)
    xhr.send(datos)
  })
}

type Opciones = Omit<RequestOptions, 'method' | 'body'>

export const http = {
  get: <T = unknown>(path: string, o?: Opciones) => request<T>(path, o),
  post: <T = unknown>(path: string, body?: unknown, o?: Opciones) => request<T>(path, { ...o, method: 'POST', body }),
  put: <T = unknown>(path: string, body?: unknown, o?: Opciones) => request<T>(path, { ...o, method: 'PUT', body }),
  patch: <T = unknown>(path: string, body?: unknown, o?: Opciones) =>
    request<T>(path, { ...o, method: 'PATCH', body, headers: { 'Content-Type': 'application/merge-patch+json', ...o?.headers } }),
  delete: <T = unknown>(path: string, o?: Opciones) => request<T>(path, { ...o, method: 'DELETE' }),
}
