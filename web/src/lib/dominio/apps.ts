/**
 * Las apps de Capacitor cargan este mismo frontend y se anuncian en el
 * User-Agent (`movil/capacitor.config.ts`): pilotos y agencias ven solo sus
 * pantallas y el chat. El backend aplica la misma regla al iniciar sesión.
 */
export const MARCA_APP_PILOTO = 'FDN-Piloto/'
export const MARCA_APP_AGENCIA = 'FDN-Agencia/'

const ua = () => (typeof navigator === 'undefined' ? '' : navigator.userAgent)

export const esAppPiloto = (userAgent: string = ua()) => userAgent.includes(MARCA_APP_PILOTO)
export const esAppAgencia = (userAgent: string = ua()) => userAgent.includes(MARCA_APP_AGENCIA)

const bajo = (ruta: string, raiz: string) => ruta === raiz || ruta.startsWith(`${raiz}/`)

export const rutaDeLaAppPiloto = (ruta: string) => bajo(ruta, '/piloto') || bajo(ruta, '/chat')
export const rutaDeLaAppAgencia = (ruta: string) => bajo(ruta, '/agencia') || bajo(ruta, '/chat')

/** En una WebView de Capacitor no hay Web Push ni `window.print()`. */
export const enAppNativa = () => typeof window !== 'undefined' && Boolean(window.Capacitor?.isNativePlatform?.())

/** La pantalla de inicio de quien entra. */
export const inicio = () => (esAppPiloto() ? '/piloto' : esAppAgencia() ? '/agencia' : '/')
