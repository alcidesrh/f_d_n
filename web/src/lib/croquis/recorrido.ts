/**
 * El pasajero que camina dentro del croquis de tablero (`Croquis` con
 * `tablero`): de la puerta al asiento al elegirlo, y del asiento a la puerta
 * al soltarlo o al anular su boleto. Solo presentación.
 *
 * La geometría es pura (puntos en píxeles dentro de la carrocería, con el
 * frente del bus arriba), así que se prueba sin navegador; `animarPasajero`
 * la pinta con la Web Animations API.
 */

export interface Punto {
  x: number
  y: number
}

/** Fotograma: posición, hacia dónde mira (grados, 0 = al frente del bus) y cuánto avanzó (0 a 1). */
export interface Paso extends Punto {
  angulo: number
  avance: number
}

/**
 * De la puerta al asiento por el pasillo: de la puerta al pasillo, por el
 * pasillo hasta la fila del asiento y de ahí al asiento. `pasillo` es la x del
 * pasillo; sin pasillo, en línea recta.
 */
export function camino(puerta: Punto, asiento: Punto, pasillo: number | null): Punto[] {
  const puntos: Punto[] = [puerta]
  if (pasillo != null) puntos.push({ x: pasillo, y: puerta.y }, { x: pasillo, y: asiento.y })
  puntos.push(asiento)
  return puntos.filter((p, i) => i === 0 || Math.hypot(p.x - puntos[i - 1]!.x, p.y - puntos[i - 1]!.y) > 0.5)
}

/** Ángulo (grados) de quien camina de `a` a `b`; 0 = mirando hacia arriba. */
const rumbo = (a: Punto, b: Punto) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90

/** El giro más corto desde `desde` hasta `hacia`, para no dar la vuelta entera. */
function girar(desde: number, hacia: number): number {
  let d = (hacia - desde) % 360
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return desde + d
}

/**
 * Fotogramas de quien camina por `puntos`: avanza parejo y gira en cada
 * esquina (cada giro cuenta como `giro` píxeles de camino). `alInicio`: empieza
 * mirando al frente, como quien se levanta del asiento; `alFinal`: termina
 * mirando al frente, como quien se sienta.
 */
export function pasos(puntos: Punto[], giro: number, extremos: { alInicio: boolean; alFinal: boolean }): { pasos: Paso[]; largo: number } {
  if (puntos.length < 2) {
    const p = puntos[0] ?? { x: 0, y: 0 }
    return { pasos: [{ ...p, angulo: 0, avance: 0 }], largo: 0 }
  }
  const crudos: Array<Punto & { angulo: number; d: number }> = []
  let angulo = extremos.alInicio ? 0 : rumbo(puntos[0]!, puntos[1]!)
  let d = 0
  crudos.push({ ...puntos[0]!, angulo, d })
  for (let i = 0; i < puntos.length - 1; i++) {
    const a = puntos[i]!
    const b = puntos[i + 1]!
    const nuevo = girar(angulo, rumbo(a, b))
    if (Math.abs(nuevo - angulo) > 1) {
      d += giro
      angulo = nuevo
      crudos.push({ ...a, angulo, d })
    }
    d += Math.hypot(b.x - a.x, b.y - a.y)
    crudos.push({ ...b, angulo, d })
  }
  if (extremos.alFinal) {
    const final = girar(angulo, 0)
    if (Math.abs(final - angulo) > 1) {
      d += giro
      crudos.push({ ...puntos[puntos.length - 1]!, angulo: final, d })
    }
  }
  return { pasos: crudos.map((c) => ({ x: c.x, y: c.y, angulo: c.angulo, avance: d ? c.d / d : 0 })), largo: d }
}

/** Cuánto dura el recorrido: unas 5 celdas por segundo, entre medio segundo y 1,8 s. */
export function tiempoDeRecorrido(largo: number, celda: number): number {
  const ms = (largo / (celda * 5)) * 1000
  return Math.round(Math.min(1800, Math.max(500, ms)))
}

/**
 * El factor de «Animaciones» (`--ap-movimiento`, Mi cuenta → Apariencia), y 0
 * si el equipo pide menos movimiento: con 0 nadie camina y el cambio es
 * inmediato.
 */
export function factorMovimiento(): number {
  if (typeof window === 'undefined') return 0
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return 0
  const f = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ap-movimiento'))
  return Number.isFinite(f) ? Math.max(0, f) : 1
}

/** Quien camina, visto desde arriba: hombros y cabeza, de frente hacia arriba. */
const SILUETA =
  '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g class="pasajero-cuerpo"><rect class="pasajero-hombros" x="7" y="15" width="26" height="11" rx="5.5"/><circle class="pasajero-cabeza" cx="20" cy="19.5" r="7.25"/></g></svg>'

export interface Pasajero {
  /** Se cumple al llegar, o al cortarse con `quitar`. */
  terminado: Promise<void>
  /** Se desvanece donde esté y se quita (otro clic sobre el mismo asiento). */
  quitar: () => void
}

/**
 * Pinta y anima dentro de `capa` (la carrocería) a quien recorre `recorrido`.
 * `entra`: aparece en la puerta, camina y se sienta (se desvanece en el
 * asiento, donde ya se ve sentado). Si no, se levanta del asiento, camina y
 * sale por la puerta. `color`: el del estado del asiento. Devuelve null si no
 * hay Web Animations (pruebas).
 */
export function animarPasajero(
  capa: HTMLElement,
  recorrido: Paso[],
  opciones: { entra: boolean; celda: number; largo: number; color: string; factor: number },
): Pasajero | null {
  const el = document.createElement('span')
  if (typeof el.animate !== 'function') return null
  el.className = 'pasajero'
  el.setAttribute('aria-hidden', 'true')
  el.style.setProperty('--pasajero', opciones.color)
  el.innerHTML = SILUETA
  capa.appendChild(el)

  const mitad = el.offsetWidth / 2 || opciones.celda * 0.4
  const fotogramas: Keyframe[] = recorrido.map((p, i) => {
    const enAsiento = opciones.entra ? i === recorrido.length - 1 : i === 0
    return { offset: p.avance, transform: `translate(${p.x - mitad}px, ${p.y - mitad}px) rotate(${p.angulo}deg) scale(${enAsiento ? 0.8 : 1})` }
  })
  // «Rápidas» (0,5) lo acorta, como al resto de las animaciones.
  const duration = Math.max(250, Math.round(tiempoDeRecorrido(opciones.largo, opciones.celda) * opciones.factor))
  const camina = el.animate(fotogramas, { duration, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'both' })
  el.animate(
    opciones.entra ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }],
    { duration, fill: 'both' },
  )

  let fin: () => void = () => {}
  const terminado = new Promise<void>((resolve) => (fin = resolve))
  const limpiar = () => {
    el.remove()
    fin()
  }
  camina.onfinish = limpiar
  camina.oncancel = limpiar
  return {
    terminado,
    quitar: () => {
      camina.onfinish = null
      camina.oncancel = null
      for (const a of el.getAnimations()) a.pause()
      el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = limpiar
    },
  }
}
