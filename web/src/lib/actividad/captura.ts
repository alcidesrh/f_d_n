/**
 * Acciones de pantalla para la bitácora diaria (nivel máximo): al navegar
 * (con lo que duró la pantalla anterior), al imprimir y al tocar un elemento
 * con `data-actividad="<acción>"`. Salen en lote cada `intervaloSegundos` y al
 * ocultar la pestaña (`keepalive`). Solo si el backend dice que este usuario se
 * sigue (`GET /api/actividad/ajustes`); si no, no se anota nada.
 *
 * El shell la arranca al entrar, le avisa de cada navegación (`navegar`) y la
 * detiene al salir.
 */
import { http, request } from '#lib/api/http.ts'
import { antesDeCerrarSesion } from '#lib/estado/sesion.svelte.ts'
import { crearCola, crearSeguimientoDePantalla, type EventoPantalla } from '#lib/dominio/actividad/cola.ts'

interface AjustesActividad {
  registrar: boolean
  intervaloSegundos: number
}

const cola = crearCola()
const pantalla = crearSeguimientoDePantalla()
let activa = false
let enviando = false
let temporizador: ReturnType<typeof setInterval> | null = null
let quitar: Array<() => void> = []
let pendiente: { ruta: string; titulo?: string } | null = null
let generacion = 0

const enviar = (eventos: EventoPantalla[], keepalive: boolean) =>
  request<null>('/actividad', { method: 'POST', body: { eventos }, silent: true, keepalive, skipUnauthorized: true })

export function anotarActividad(accion: string, detalle?: Record<string, unknown>) {
  if (!activa) return
  cola.anotar({ accion, pantalla: pantalla.ruta ?? location.pathname, fecha: Date.now(), ...(detalle ? { detalle } : {}) })
}

/** El shell la llama en cada navegación terminada. */
export function navegar(ruta: string, titulo?: string) {
  if (!activa) {
    pendiente = { ruta, titulo }
    return
  }
  const e = pantalla.navegar(ruta, titulo || undefined, Date.now())
  if (e) cola.anotar(e)
}

/** Manda lo pendiente (en lotes). Lo que falla vuelve a la cola. */
export async function vaciarActividad(keepalive = false) {
  if (!activa || enviando) return
  enviando = true
  try {
    while (cola.tamano > 0) {
      const lote = cola.tomar()
      try {
        await enviar(lote, keepalive)
      } catch {
        cola.devolver(lote)
        break
      }
    }
  } finally {
    enviando = false
  }
}

export async function iniciarActividad() {
  detenerActividad()
  const mia = ++generacion
  let intervalo = 30
  try {
    const ajustes = await http.get<AjustesActividad>('/actividad/ajustes', { silent: true })
    if (!ajustes.registrar || mia !== generacion) return
    intervalo = ajustes.intervaloSegundos
  } catch {
    return
  }
  activa = true
  if (pendiente) navegar(pendiente.ruta, pendiente.titulo)
  else navegar(location.pathname, document.title)

  const alImprimir = () => anotarActividad('imprimir', { titulo: document.title })
  window.addEventListener('beforeprint', alImprimir)
  quitar.push(() => window.removeEventListener('beforeprint', alImprimir))

  const alTocar = (ev: MouseEvent) => {
    const el = (ev.target as Element | null)?.closest?.('[data-actividad]')
    const accion = el?.getAttribute('data-actividad')
    if (accion) anotarActividad(accion, { texto: el?.textContent?.trim().slice(0, 80) || undefined })
  }
  document.addEventListener('click', alTocar, true)
  quitar.push(() => document.removeEventListener('click', alTocar, true))

  const alOcultar = () => document.visibilityState === 'hidden' && void vaciarActividad(true)
  document.addEventListener('visibilitychange', alOcultar)
  quitar.push(() => document.removeEventListener('visibilitychange', alOcultar))

  quitar.push(antesDeCerrarSesion(() => vaciarActividad()))
  temporizador = setInterval(() => void vaciarActividad(), Math.max(10, intervalo) * 1000)
}

/** Deja de escuchar. Lo pendiente sale antes del logout (`antesDeCerrarSesion`). */
export function detenerActividad() {
  generacion++
  if (temporizador) clearInterval(temporizador)
  temporizador = null
  quitar.forEach((q) => q())
  quitar = []
  activa = false
  pendiente = null
  pantalla.reiniciar()
}
