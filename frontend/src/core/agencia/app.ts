/**
 * La app de agencias (ADR-086): el mismo frontend, cargado por el APK de
 * agencias, que agrega `FDN-Agencia/<versión>` a su User-Agent
 * (`movil/capacitor.config.ts` con `FDN_APP=agencia`). Con esa marca el backend
 * solo deja entrar a usuarios de una agencia (`App\Agencia\ReglasAccesoAgencia`);
 * aquí elige el diseño y las rutas.
 */
export const MARCA_APP_AGENCIA = 'FDN-Agencia/'

export function esAppAgencia(userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return userAgent.includes(MARCA_APP_AGENCIA)
}

/** Lo que la agencia puede abrir en su app: sus pantallas y el chat. */
export function rutaDeLaAppAgencia(ruta: string): boolean {
  return ruta === '/agencia' || ruta.startsWith('/agencia/') || ruta === '/chat' || ruta.startsWith('/chat/')
}
