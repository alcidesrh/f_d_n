/** REST del manual de uso (`/api/manual`, ADR-083). */
import { config } from '@/core/config'
import { HttpError, http, request, subir } from '@/core/http'
import type { TreeNode } from '@/core/outline/outline'
import type { EntradaDetalle, EntradaIndice, Indice, Recurso, TipoEntrada } from './tipos'

const BASE = '/manual'

/** Tamaño de cada parte de una subida: por debajo de lo que PHP recibe en una petición (`Recursos::PARTE`). */
export const PARTE = 8 * 1024 * 1024

export const fetchIndice = (editar = false) => http.get<Indice>(editar ? `${BASE}?editar=1` : BASE)

export const fetchEntrada = (id: number) => http.get<EntradaDetalle>(`${BASE}/entradas/${id}`)

/** Nace en borrador: se publica al marcarla visible. */
export interface NuevaEntrada {
  tipo: TipoEntrada
  padre: number | null
  titulo: string
}

export const crearEntrada = (p: NuevaEntrada) =>
  http.post<{ entradas: EntradaIndice[]; entrada: EntradaDetalle }>(`${BASE}/entradas`, p)

/** Publicar o no va aparte (`publicar`). */
export interface CambiosEntrada {
  titulo: string
  icono: string | null
  resumen: string | null
  bloques?: EntradaDetalle['bloques']
}

export const guardarEntrada = (id: number, p: CambiosEntrada) =>
  request<{ entradas: EntradaIndice[]; entrada: EntradaDetalle }>(`${BASE}/entradas/${id}`, {
    method: 'PUT',
    body: p,
  })

/**
 * Publicar (con los temas que la contienen y, si es un tema, todo lo que
 * tiene dentro) o pasar a borrador. `publicadas`: cuántas salieron de borrador.
 */
export const publicar = (id: number, visible: boolean) =>
  request<{ entradas: EntradaIndice[]; entrada: EntradaDetalle; publicadas: number }>(
    `${BASE}/entradas/${id}/publicacion`,
    { method: 'PUT', body: { visible } },
  )

export const eliminarEntrada = (id: number) =>
  http.delete<{ entradas: EntradaIndice[] }>(`${BASE}/entradas/${id}`)

export const ordenar = (arbol: TreeNode[]) =>
  request<{ entradas: EntradaIndice[] }>(`${BASE}/orden`, {
    method: 'PUT',
    body: {
      arbol: arbol.map(function nodo(n): unknown {
        return { id: n.id, hijos: (n.children ?? []).map(nodo) }
      }),
    },
  })

export const fetchRecursos = () => http.get<{ recursos: Recurso[] }>(`${BASE}/recursos`)

export const eliminarRecurso = (id: number) =>
  http.delete<{ recursos: Recurso[] }>(`${BASE}/recursos/${id}`)

/**
 * Sube un archivo por partes de `PARTE` bytes (los videos pasan de lo que
 * el servidor recibe de una vez), con el avance total 0–1. Si el servidor
 * dice que falta algo (409 con `recibidos`), sigue desde ahí.
 */
export async function subirRecurso(
  archivo: File,
  alAvanzar?: (fraccion: number) => void,
): Promise<Recurso> {
  const subida = Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) =>
    b.toString(16).padStart(2, '0'),
  ).join('')
  const total = archivo.size
  let desde = 0
  let reintentos = 0
  for (;;) {
    const parte = archivo.slice(desde, Math.min(desde + PARTE, total))
    const q = new URLSearchParams({
      subida,
      desde: String(desde),
      total: String(total),
      nombre: archivo.name,
    })
    try {
      const r = await subir<{ recibidos: number; recurso: Recurso | null }>(
        `${BASE}/recursos?${q}`,
        parte,
        'parte',
        (f) => alAvanzar?.((desde + f * parte.size) / total),
      )
      if (r.recurso) return r.recurso
      desde = r.recibidos
    } catch (e) {
      const recibidos =
        e instanceof HttpError && e.status === 409 && (e.body as { recibidos?: unknown })?.recibidos
      if (typeof recibidos !== 'number' || recibidos === 0 || ++reintentos > 3) throw e
      desde = recibidos
    }
  }
}

/** URL absoluta de un archivo (firmada; sirve en `<img>`, `<video>` y enlaces sin el Bearer). */
export const urlRecurso = (r: Recurso, descargar = false) =>
  `${config.restUrl}${r.url}${descargar ? '&descargar=1' : ''}`
