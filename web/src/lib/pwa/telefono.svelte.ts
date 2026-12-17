/**
 * Lo nativo de las apps del teléfono que no son notificaciones (`nativo.ts`):
 * vibrar al confirmar, el color de los íconos de las barras del sistema y la
 * conexión. Todo se pregunta antes si corre dentro del shell de Capacitor
 * (`movil/`): en el navegador no vibra ni toca las barras, y la conexión se
 * lee de los eventos del propio navegador, que la WebView también da.
 *
 * Los complementos se bajan solo dentro de la app (como el de notificaciones).
 * Un APK instalado antes de que se sumara un complemento no lo tiene: la
 * llamada falla y se ignora, la app sigue igual.
 */
import { esAppNativa } from './nativo.ts'

export type Vibracion = 'exito' | 'aviso' | 'toque'

/** Ver el comentario de `cargar()` en `nativo.ts`: se guarda el módulo, no el complemento. */
let haptica: Promise<typeof import('@capacitor/haptics')> | null = null

/** Una vibración corta: `exito` al confirmar una venta o un reporte, `aviso` si algo no salió, `toque` al elegir. */
export async function vibrar(tipo: Vibracion = 'exito'): Promise<void> {
  if (!esAppNativa()) return
  try {
    const m = await (haptica ??= import('@capacitor/haptics'))
    if (tipo === 'toque') await m.Haptics.impact({ style: m.ImpactStyle.Light })
    else await m.Haptics.notification({ type: tipo === 'exito' ? m.NotificationType.Success : m.NotificationType.Warning })
  } catch {
    // Un APK sin el complemento: sin vibración.
  }
}

let barras: Promise<typeof import('@capacitor/core')> | null = null

/**
 * Las barras del sistema (hora, batería, navegación) quedan sobre la página
 * (de borde a borde, ADR-060): sus íconos van claros sobre fondo oscuro y
 * oscuros sobre fondo claro.
 */
export async function pintarBarras(oscuro: boolean): Promise<void> {
  if (!esAppNativa()) return
  try {
    const m = await (barras ??= import('@capacitor/core'))
    await m.SystemBars.setStyle({ style: oscuro ? m.SystemBarsStyle.Dark : m.SystemBarsStyle.Light })
  } catch {
    // Versiones de Android o del shell sin SystemBars: quedan como las pinta el sistema.
  }
}

/** Si el teléfono tiene red. Un solo estado para toda la app, con los eventos del navegador. */
class Conexion {
  enLinea = $state(true)
  #iniciada = false

  iniciar() {
    if (this.#iniciada || typeof window === 'undefined') return
    this.#iniciada = true
    this.enLinea = navigator.onLine
    addEventListener('online', () => (this.enLinea = true))
    addEventListener('offline', () => (this.enLinea = false))
  }
}

export const conexion = new Conexion()
