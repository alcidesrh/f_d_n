/**
 * Las pantallas que un enlace de la administración puede abrir (las de
 * `pantallas.ts` que piden sesión) y cómo se convierte un destino guardado en
 * una dirección: ruta por nombre con sus parámetros, path interno o externo.
 */
import { destinoValido, parametrosDeRuta, ubicacion } from '#lib/dominio/administracion/disposicion.ts'
import type { Destino } from '#lib/dominio/administracion/tipos.ts'
import { enlace, pantalla, PANTALLAS } from '#lib/pantallas.ts'

export interface RutaApp {
  name: string
  path: string
  titulo: string
}

export const RUTAS: RutaApp[] = PANTALLAS.filter((p) => !p.publica)
  .map((p) => ({ name: p.name, path: p.path, titulo: p.titulo }))
  .sort((a, b) => a.titulo.localeCompare(b.titulo, 'es'))

export const existe = (nombre: string) => !!pantalla(nombre)

export const parametrosDe = (nombre: string | null | undefined) => parametrosDeRuta(nombre ? (pantalla(nombre)?.path ?? '') : '')

/** Se puede guardar: pantalla que existe con sus parámetros obligatorios, o un path válido. */
export function valido(d: Destino | null): boolean {
  if (!d) return false
  if (!d.ruta) return destinoValido(d)
  const obligatorios = parametrosDe(d.ruta).filter((p) => !p.opcional).map((p) => p.nombre)
  return existe(d.ruta) && destinoValido(d, obligatorios)
}

/** A dónde lleva al pulsarlo; null si su pantalla ya no existe. */
export function vinculo(d: Destino | null | undefined): { href: string; externo: boolean } | null {
  const u = ubicacion(d, existe)
  if (!u) return null
  if (u.tipo === 'externa') return { href: u.href, externo: true }
  if (u.tipo === 'path') return { href: u.to, externo: false }
  const href = enlace(u.to.name, u.to.params)
  return href ? { href, externo: false } : null
}
