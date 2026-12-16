/**
 * Recorrido de un pasajero dentro del croquis de tablero (`BusMap` con
 * `tablero`): de la puerta al asiento al elegirlo y del asiento a la puerta al
 * soltarlo o anular su boleto. Solo presentación.
 *
 * La geometría es pura (puntos en píxeles dentro de la rejilla de una planta),
 * así que se prueba sin navegador; `animarPasajero` la pinta con la Web
 * Animations API.
 */

export interface Punto {
  x: number
  y: number
}

/** Fotograma del recorrido: posición, hacia dónde mira (grados, 0 = al frente del bus) y cuánto avanzó (0–1). */
export interface Paso extends Punto {
  angulo: number
  avance: number
}

/**
 * Camino de la puerta al asiento por el pasillo: de la puerta al pasillo, por
 * el pasillo hasta la altura del asiento y de ahí al asiento. `pasillo` es la
 * coordenada del pasillo en el eje transversal del bus (x en vertical, y en
 * horizontal); sin pasillo, en línea recta.
 */
export function camino(puerta: Punto, asiento: Punto, pasillo: number | null, horizontal: boolean): Punto[] {
  const puntos: Punto[] = [puerta]
  if (pasillo != null) {
    if (horizontal) {
      puntos.push({ x: puerta.x, y: pasillo }, { x: asiento.x, y: pasillo })
    } else {
      puntos.push({ x: pasillo, y: puerta.y }, { x: pasillo, y: asiento.y })
    }
  }
  puntos.push(asiento)
  return sinRepetidos(puntos)
}

function sinRepetidos(puntos: Punto[]): Punto[] {
  return puntos.filter((p, i) => i === 0 || Math.hypot(p.x - puntos[i - 1]!.x, p.y - puntos[i - 1]!.y) > 0.5)
}

/** Ángulo (grados) de quien camina de `a` a `b`; 0 = mirando hacia arriba. */
const rumbo = (a: Punto, b: Punto) => (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI + 90

/** El giro más corto desde `desde` hasta `hacia` (para no dar la vuelta entera). */
function girar(desde: number, hacia: number): number {
  let d = (hacia - desde) % 360
  if (d > 180) d -= 360
  if (d < -180) d += 360
  return desde + d
}

/**
 * Fotogramas de quien camina por `puntos`: avanza a velocidad pareja y gira en
 * cada esquina (`giro`, en píxeles equivalentes). `alInicio`: empieza mirando
 * al frente del bus (`frente`), como quien se levanta del asiento; `alFinal`:
 * termina mirando al frente, como quien se sienta.
 */
export function pasos(puntos: Punto[], frente: number, giro: number, extremos: { alInicio: boolean; alFinal: boolean }): { pasos: Paso[]; largo: number } {
  if (puntos.length < 2) {
    const p = puntos[0] ?? { x: 0, y: 0 }
    return { pasos: [{ ...p, angulo: frente, avance: 0 }], largo: 0 }
  }
  const crudos: Array<Punto & { angulo: number; d: number }> = []
  let angulo = extremos.alInicio ? frente : rumbo(puntos[0]!, puntos[1]!)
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
    const final = girar(angulo, frente)
    if (Math.abs(final - angulo) > 1) {
      d += giro
      crudos.push({ ...puntos[puntos.length - 1]!, angulo: final, d })
    }
  }
  return { pasos: crudos.map((c) => ({ x: c.x, y: c.y, angulo: c.angulo, avance: d ? c.d / d : 0 })), largo: d }
}

/** Duración del recorrido: unas 5 celdas por segundo, entre medio segundo y 1,8 s. */
export function duracion(largo: number, celda: number): number {
  const ms = (largo / (celda * 5)) * 1000
  return Math.round(Math.min(1800, Math.max(500, ms)))
}

export const reducirMovimiento = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

/** Silueta de quien camina, vista desde arriba: hombros y cabeza, de frente hacia arriba. */
const SILUETA = `<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false"><g class="bm-pasajero__cuerpo"><rect class="bm-pasajero__hombros" x="7" y="15" width="26" height="11" rx="5.5"/><circle class="bm-pasajero__cabeza" cx="20" cy="19.5" r="7.25"/></g></svg>`

export interface Pasajero {
  /** Termina al llegar (o al cortarse con `quitar`). */
  terminado: Promise<void>
  /** Se desvanece donde esté y se quita (otro clic sobre el mismo asiento). */
  quitar: () => void
}

/**
 * Pinta y anima a quien camina dentro de `capa` (la rejilla de la planta) por
 * `recorrido` (de `pasos`). `entra`: aparece en la puerta, camina y se sienta
 * (se desvanece en el asiento). Si no, se levanta del asiento, camina y sale
 * por la puerta. `color`: el del estado del asiento. Sin Web Animations
 * (pruebas) devuelve null.
 */
export function animarPasajero(capa: HTMLElement, recorrido: Paso[], opciones: { entra: boolean; celda: number; largo: number; color: string }): Pasajero | null {
  const el = document.createElement('span')
  if (typeof el.animate !== 'function') return null
  el.className = 'bm-pasajero'
  el.setAttribute('aria-hidden', 'true')
  el.style.setProperty('--bm-pasajero', opciones.color)
  el.innerHTML = SILUETA
  capa.appendChild(el)

  const mitad = el.offsetWidth / 2 || opciones.celda * 0.4
  const sentado = 0.8
  const fotogramas: Keyframe[] = recorrido.map((p, i) => {
    const enAsiento = opciones.entra ? i === recorrido.length - 1 : i === 0
    return { offset: p.avance, transform: `translate(${p.x - mitad}px, ${p.y - mitad}px) rotate(${p.angulo}deg) scale(${enAsiento ? sentado : 1})` }
  })
  const duration = duracion(opciones.largo, opciones.celda)
  const camina = el.animate(fotogramas, { duration, easing: 'cubic-bezier(0.45, 0, 0.3, 1)', fill: 'both' })
  // Aparece en la puerta y se desvanece al sentarse; al salir, se desvanece en la puerta.
  el.animate(opciones.entra ? [{ opacity: 0 }, { opacity: 1, offset: 0.1 }, { opacity: 1, offset: 0.88 }, { opacity: 0 }] : [{ opacity: 1 }, { opacity: 1, offset: 0.86 }, { opacity: 0 }], { duration, fill: 'both' })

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
      for (const a of el.getAnimations()) a.pause()
      el.animate([{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], { duration: 160, fill: 'forwards' }).onfinish = limpiar
    },
  }
}
