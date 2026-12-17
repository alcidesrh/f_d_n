/**
 * Traducción con los diccionarios de `mensajes/*.ts` (puro). Mismo formato que
 * tenían con vue-i18n, para no tocar las traducciones:
 * - `{nombre}` se reemplaza por el valor; `{n}` y `{count}` valen el número del plural.
 * - Plural con `|`: dos formas son «uno | varios»; tres, «cero | uno | varios».
 */
import type es from './mensajes/es.ts'

export type Mensajes = typeof es

type Hojas<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string ? `${P}${K}` : T[K] extends Record<string, unknown> ? Hojas<T[K], `${P}${K}.`> : never
}[keyof T & string]

/** Toda clave con texto: `buscador.origen`, `salidas.libresCupo`… */
export type Clave = Hojas<Mensajes>
export type Valores = Record<string, string | number>

export type Traductor = {
  (clave: Clave, valores?: Valores): string
  (clave: Clave, n: number, valores?: Valores): string
}

/** La forma del plural para `n` (las reglas de vue-i18n, que usan las traducciones). */
export function forma(formas: string[], n: number): string {
  const k = formas.length === 2 ? (n === 1 ? 0 : 1) : n === 0 ? 0 : n === 1 ? 1 : 2
  return formas[Math.min(k, formas.length - 1)]!.trim()
}

export function interpolar(texto: string, valores: Valores): string {
  return texto.replace(/\{\s*(\w+)\s*\}/g, (todo, nombre: string) => (nombre in valores ? String(valores[nombre]) : todo))
}

export function buscar(mensajes: unknown, clave: string): string | undefined {
  let nodo = mensajes
  for (const parte of clave.split('.')) {
    if (nodo === null || typeof nodo !== 'object') return undefined
    nodo = (nodo as Record<string, unknown>)[parte]
  }
  return typeof nodo === 'string' ? nodo : undefined
}

/** Un traductor sobre un diccionario; una clave que falta se ve tal cual (así se nota). */
export function crearTraductor(mensajes: Mensajes): Traductor {
  return ((clave: Clave, a?: number | Valores, b?: Valores) => {
    const texto = buscar(mensajes, clave)
    if (texto === undefined) return clave
    if (typeof a === 'number') {
      const formas = texto.split('|')
      const elegido = formas.length > 1 ? forma(formas, a) : texto
      return interpolar(elegido, { n: a, count: a, ...b })
    }
    return a ? interpolar(texto, a) : texto
  }) as Traductor
}

/** Todas las claves con texto de un diccionario (para comparar idiomas en las pruebas). */
export function claves(mensajes: unknown, prefijo = ''): string[] {
  if (mensajes === null || typeof mensajes !== 'object') return [prefijo]
  return Object.entries(mensajes as Record<string, unknown>).flatMap(([k, v]) => claves(v, prefijo ? `${prefijo}.${k}` : k))
}
