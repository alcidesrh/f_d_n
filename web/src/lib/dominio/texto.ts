/** Búsqueda sin tildes ni mayúsculas. */
export const normalizar = (s: string | null | undefined) => (s ?? '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export const palabras = (texto: string) => normalizar(texto).split(/\s+/).filter(Boolean)
