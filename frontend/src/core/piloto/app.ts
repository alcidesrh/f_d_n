/**
 * La app de pilotos (ADR-085): el mismo frontend, cargado por el APK de pilotos,
 * que agrega `FDN-Piloto/<versión>` a su User-Agent (`movil/capacitor.config.ts`).
 * Con esa marca el backend solo deja entrar a pilotos, y a los pilotos solo con
 * ella (`App\Piloto\ReglasAccesoPiloto`); aquí elige el diseño y las rutas.
 */
export const MARCA_APP_PILOTO = 'FDN-Piloto/'

export function esAppPiloto(userAgent: string = typeof navigator === 'undefined' ? '' : navigator.userAgent): boolean {
  return userAgent.includes(MARCA_APP_PILOTO)
}

/** Lo que el piloto puede abrir en su app: sus pantallas y el chat. */
export function rutaDeLaAppPiloto(ruta: string): boolean {
  return ruta === '/piloto' || ruta.startsWith('/piloto/') || ruta === '/chat' || ruta.startsWith('/chat/')
}
