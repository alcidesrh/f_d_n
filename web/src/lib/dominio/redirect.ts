/**
 * Volver a donde iba tras iniciar sesión: el guard y el 401 central mandan al
 * login con `?redirect=<ruta>`. Solo rutas internas, nunca otro origen ni el
 * propio login.
 */
export const REDIRECT_QUERY = 'redirect'

export function destinoSeguro(valor: unknown): string | null {
  const ruta = Array.isArray(valor) ? valor[0] : valor
  if (typeof ruta !== 'string' || !ruta.startsWith('/') || ruta.startsWith('//') || ruta.includes('\\')) return null
  const camino = ruta.split(/[?#]/, 1)[0]
  if (camino === '/' || camino === '/login') return null
  return ruta
}

/** La dirección del login que recuerda `ruta` (si vale la pena recordarla). */
export function loginHacia(ruta: string): string {
  const destino = destinoSeguro(ruta)
  return destino ? `/login?${new URLSearchParams({ [REDIRECT_QUERY]: destino })}` : '/login'
}
