import { describe, expect, it } from 'vitest'
import { disponer, nombreCorto, partesHora, repartido } from '@/recorrido'

describe('nombreCorto', () => {
  it('deja el lugar, sin el municipio ni el departamento', () => {
    expect(nombreCorto('Santa Elena, Flores, Peten')).toBe('Santa Elena')
    expect(nombreCorto('Guatemala')).toBe('Guatemala')
    expect(nombreCorto(null)).toBe('')
  })
})

describe('repartido', () => {
  it('el del medio primero y luego el de cada mitad', () => {
    expect(repartido([1, 2, 3, 4, 5, 6, 7])).toEqual([4, 2, 6, 1, 3, 5, 7])
    expect(repartido([])).toEqual([])
  })
})

describe('partesHora', () => {
  it('separa el periodo del día en los idiomas de 12 horas', () => {
    // Intl separa «p.» y «m.» con un espacio fino que no corta la línea.
    expect(partesHora('2026-12-03T20:50:00-06:00', 'es-GT')).toEqual({ hora: '8:50', periodo: 'p. m.' })
    expect(partesHora('2026-12-03T20:50:00-06:00', 'en-US')).toEqual({ hora: '8:50', periodo: 'PM' })
    expect(partesHora('2026-12-03T20:50:00-06:00', 'fr-FR')).toEqual({ hora: '20:50', periodo: '' })
  })
})

describe('disponer', () => {
  const visibles = (d: ReturnType<typeof disponer>) => d.rotulos.map((r) => r.visible)

  it('ruta completa con lugar: paradas parejas y todos los rótulos', () => {
    const d = disponer({ ancho: 400, bus: 24, rotulos: [40, 40, 40, 40, 40], nombres: [40, 40, 40, 40, 40], sube: 0, baja: 4 })
    expect(d.x).toEqual([12, 106, 200, 294, 388])
    expect(visibles(d)).toEqual([true, true, true, true, true])
    expect(d.rotulos.map((r) => r.ancla)).toEqual(['inicio', 'centro', 'centro', 'centro', 'fin'])
  })

  it('en poco ancho las paradas de en medio llevan rótulo mientras quepan, empezando por la del medio', () => {
    const d = disponer({ ancho: 200, bus: 24, rotulos: [60, 60, 60, 60, 60], nombres: [60, 60, 60, 60, 60], sube: 0, baja: 4 })
    expect(visibles(d)).toEqual([true, false, true, false, true])
  })

  it('si los rótulos del cliente no caben parejos, su tramo se ensancha y los demás se aprietan', () => {
    const d = disponer({ ancho: 400, bus: 24, rotulos: Array(9).fill(60), nombres: Array(9).fill(60), sube: 4, baja: 5 })
    expect(d.x[5]! - d.x[4]!).toBe(68) // 30 + 8 + 30: lo justo
    expect(d.x[4]! - d.x[3]!).toBe(d.x[1]! - d.x[0]!) // parejos por dentro
    expect(d.rotulos[4]).toMatchObject({ visible: true, ancla: 'centro', compacto: false, izquierda: 158 })
    expect(d.rotulos[5]).toMatchObject({ visible: true, ancla: 'centro', compacto: false, izquierda: 226 })
    expect(visibles(d)).toEqual([true, false, true, false, true, true, false, false, true])
  })

  it('una punta del bus que entera no cabe va solo con su nombre', () => {
    const d = disponer({ ancho: 240, bus: 24, rotulos: [110, 80, 80], nombres: [60, 70, 70], sube: 1, baja: 2 })
    expect(d.x).toEqual([12, 112, 228])
    expect(d.rotulos[0]).toEqual({ visible: true, ancla: 'inicio', compacto: true, izquierda: 0, recorte: null })
    expect(d.rotulos[1]).toEqual({ visible: true, ancla: 'centro', compacto: false, izquierda: 72, recorte: null })
    expect(d.rotulos[2]).toEqual({ visible: true, ancla: 'fin', compacto: false, izquierda: 160, recorte: null })
  })

  it('si ni con el nombre solo cabe, la punta del bus va con el nombre cortado en el lugar que quede', () => {
    const d = disponer({ ancho: 300, bus: 24, rotulos: [60, 80, 80, 140], nombres: [60, 70, 70, 130], sube: 1, baja: 2 })
    expect(d.rotulos[3]).toMatchObject({ visible: true, ancla: 'fin', compacto: true })
    expect(d.rotulos[3]!.recorte).toBeGreaterThanOrEqual(48)
    expect(d.rotulos[3]!.recorte! + d.rotulos[3]!.izquierda).toBe(300)
  })

  it('sin lugar ni para los rótulos del cliente, se esconden primero las puntas del bus', () => {
    const d = disponer({ ancho: 200, bus: 24, rotulos: [90, 80, 80, 90], nombres: [80, 70, 70, 80], sube: 1, baja: 2, recorteMinimo: 60 })
    expect(d.rotulos[1]!.visible).toBe(true)
    expect(d.rotulos[2]!.visible).toBe(true)
    expect(d.rotulos[0]!.visible).toBe(false)
    expect(d.rotulos[3]!.visible).toBe(false)
  })
})
