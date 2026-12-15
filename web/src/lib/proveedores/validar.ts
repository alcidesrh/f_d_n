/** Validaciones de los formularios de proveedores, iguales a las del backend. */

/** Dominio en minúsculas (`ejemplo.com`, `correo.ejemplo.com`). */
export const dominioValido = (d: string) => /^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d.trim().toLowerCase())

export const direccionValida = (d: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.trim())

/** Clave pública Ed25519 en base64 (32 bytes), como la da MailPace. Vacía vale. */
export function claveValida(clave: string): boolean {
  const c = clave.trim()
  if (c === '') return true
  try {
    return atob(c).length === 32
  } catch {
    return false
  }
}

/** URL https. */
export function urlValida(url: string): boolean {
  try {
    return new URL(url.trim()).protocol === 'https:'
  } catch {
    return false
  }
}

/** Parte del dominio de una dirección, en minúsculas. */
export const dominioDe = (direccion: string) => direccion.slice(direccion.lastIndexOf('@') + 1).toLowerCase()

/** Fecha y hora cortas del último cambio. */
export const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guatemala' }).format(new Date(iso))
