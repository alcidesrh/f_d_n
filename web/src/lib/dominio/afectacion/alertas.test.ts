import { describe, expect, it } from 'vitest'
import { porMostrar } from './alertas.ts'
import type { AlertaAfectacion } from './tipos.ts'

const alerta = (
  id: number,
  prioridad: AlertaAfectacion['prioridad'] = 'grave',
): AlertaAfectacion => ({
  id,
  tipo: 'Avería del bus (piloto)',
  prioridad,
  descripcion: 'Frenos con ruido',
  partes: ['Frenos'],
  lugar: 'bus 120',
  reportadaPor: 'Juan Pérez',
  creadaEn: '2026-12-13T08:00:00-06:00',
})

describe('porMostrar', () => {
  it('deja fuera las ya revisadas en la sesión y conserva el orden', () => {
    expect(
      porMostrar([alerta(3, 'urgente'), alerta(1), alerta(2)], new Set([1])).map((a) => a.id),
    ).toEqual([3, 2])
  })

  it('sin revisadas, todas', () => {
    expect(porMostrar([alerta(1)], new Set())).toHaveLength(1)
  })
})
