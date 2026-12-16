import { describe, expect, it } from 'vitest'
import { camino, duracion, pasos } from '../recorrido'

describe('recorrido del pasajero', () => {
  it('va de la puerta al pasillo, por el pasillo y de ahí al asiento', () => {
    const puntos = camino({ x: 200, y: 20 }, { x: 20, y: 300 }, 110, false)
    expect(puntos).toEqual([
      { x: 200, y: 20 },
      { x: 110, y: 20 },
      { x: 110, y: 300 },
      { x: 20, y: 300 },
    ])
  })

  it('en horizontal el pasillo es una altura y se camina a lo largo', () => {
    expect(camino({ x: 20, y: 200 }, { x: 300, y: 20 }, 110, true)).toEqual([
      { x: 20, y: 200 },
      { x: 20, y: 110 },
      { x: 300, y: 110 },
      { x: 300, y: 20 },
    ])
  })

  it('sin pasillo va en línea recta y no repite puntos', () => {
    expect(camino({ x: 0, y: 0 }, { x: 10, y: 10 }, null, false)).toHaveLength(2)
    expect(camino({ x: 110, y: 20 }, { x: 20, y: 20 }, 110, false)).toEqual([
      { x: 110, y: 20 },
      { x: 20, y: 20 },
    ])
  })

  it('al entrar termina sentado mirando al frente; al salir empieza así', () => {
    const puntos = [
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 },
    ]
    const entra = pasos(puntos, 0, 10, { alInicio: false, alFinal: true })
    expect(entra.pasos[0]!.angulo).toBe(180) // baja por el pasillo
    expect(entra.pasos.at(-1)!.angulo % 360).toBe(0)
    expect(entra.pasos.at(-1)!.avance).toBe(1)
    // Los giros son los cortos: nunca más de media vuelta entre fotogramas.
    for (let i = 1; i < entra.pasos.length; i++) expect(Math.abs(entra.pasos[i]!.angulo - entra.pasos[i - 1]!.angulo)).toBeLessThanOrEqual(180)

    const sale = pasos([...puntos].reverse(), 0, 10, { alInicio: true, alFinal: false })
    expect(sale.pasos[0]!.angulo).toBe(0)
    expect(sale.largo).toBe(entra.largo)
  })

  it('el avance crece de 0 a 1 y la duración queda entre medio segundo y 1,8 s', () => {
    const { pasos: p, largo } = pasos(
      [
        { x: 0, y: 0 },
        { x: 0, y: 50 },
      ],
      0,
      5,
      { alInicio: true, alFinal: true },
    )
    const avances = p.map((x) => x.avance)
    expect(avances).toEqual([...avances].sort((a, b) => a - b))
    expect(p[0]!.avance).toBe(0)
    expect(p.at(-1)!.avance).toBe(1)
    expect(duracion(largo, 40)).toBe(500)
    expect(duracion(40 * 100, 40)).toBe(1800)
  })
})
