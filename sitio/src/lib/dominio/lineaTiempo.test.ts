import { describe, expect, it } from 'vitest'
import { LineaTiempo, entradaSalida, salida, type Motor } from './lineaTiempo'

/** Un reloj a mano: cada `paso` avanza el tiempo y corre el cuadro pedido. */
function reloj() {
  let ms = 0
  let siguiente: (() => void) | null = null
  const motor: Motor = {
    ahora: () => ms,
    cuadro: (f) => ((siguiente = f), 1),
    cancelar: () => (siguiente = null),
  }
  const paso = (seg: number) => {
    ms += seg * 1000
    const f = siguiente
    siguiente = null
    f?.()
  }
  return { motor, paso }
}

describe('LineaTiempo', () => {
  it('avanza cada tramo desde su inicio y termina después del último', () => {
    const { motor, paso } = reloj()
    const a: number[] = []
    const b: number[] = []
    let fin = 0
    new LineaTiempo(() => fin++, motor)
      .tramo(0, 1, (t) => a.push(t))
      .tramo(0.5, 1, (t) => b.push(t))
      .iniciar()
    paso(0.25)
    paso(0.5)
    paso(0.5)
    paso(1)
    expect(a).toEqual([0.25, 0.75, 1, 1])
    expect(b).toEqual([0.25, 0.75, 1])
    expect(fin).toBe(1)
  })

  it('en pausa no corre el tiempo', () => {
    const { motor, paso } = reloj()
    const a: number[] = []
    const lt = new LineaTiempo(() => {}, motor).tramo(0, 2, (t) => a.push(t)).iniciar()
    paso(0.5)
    lt.pausar()
    paso(5)
    lt.reanudar()
    paso(0.5)
    expect(a).toEqual([0.25, 0.5])
  })

  it('los suavizados van de 0 a 1', () => {
    for (const f of [salida, entradaSalida]) {
      expect(f(0)).toBe(0)
      expect(f(1)).toBe(1)
    }
  })
})
