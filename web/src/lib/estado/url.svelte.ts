import { page } from '$app/state'

/**
 * La dirección que se ve. `goto(..., { shallow: true })` cambia la barra de
 * direcciones sin navegar, y entonces `page.url` se queda con la anterior: la
 * nueva está en `page.shallow.url` hasta la siguiente navegación de verdad.
 */
export function urlActual() {
  return page.shallow?.url ?? page.url
}
