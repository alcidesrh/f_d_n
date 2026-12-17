import { describe, expect, it } from 'vitest'
import { cuerpo, faltaEnPaso, vacio, type BorradorReporte } from './reporte.ts'

const con = (cambios: Partial<BorradorReporte>): BorradorReporte => ({ ...vacio(), ...cambios })

describe('faltaEnPaso', () => {
  it('pide el tipo primero', () => {
    expect(faltaEnPaso(0, vacio())).toBe('Elija qué tipo de afectación es.')
    expect(faltaEnPaso(0, con({ tipo: 'bus' }))).toBeNull()
  })

  it('del bus pide las partes y, con «Otra», el texto', () => {
    expect(faltaEnPaso(1, con({ tipo: 'bus' }))).toBe('Marque qué partes del bus están afectadas.')
    expect(faltaEnPaso(1, con({ tipo: 'bus', partes: ['Frenos'] }))).toBeNull()
    expect(faltaEnPaso(1, con({ tipo: 'bus', partes: ['Otra'] }))).toBe(
      'Describa la otra parte afectada.',
    )
    expect(
      faltaEnPaso(1, con({ tipo: 'bus', partes: ['Otra'], descripcion: 'El espejo' })),
    ).toBeNull()
  })

  it('externa y pasajeros piden el texto', () => {
    expect(faltaEnPaso(1, con({ tipo: 'externa', descripcion: '  ' }))).toBe(
      'Describa la afectación.',
    )
    expect(faltaEnPaso(1, con({ tipo: 'pasajeros', descripcion: 'Un pasajero ebrio' }))).toBeNull()
  })

  it('luego la urgencia', () => {
    const b = con({ tipo: 'externa', descripcion: 'Bloqueo en el km 40' })
    expect(faltaEnPaso(2, b)).toBe('Elija la urgencia.')
    expect(faltaEnPaso(3, { ...b, urgencia: 'grave' })).toBeNull()
  })
})

describe('cuerpo', () => {
  it('solo manda partes para el bus y el texto recortado', () => {
    expect(
      cuerpo(
        con({ tipo: 'externa', partes: ['Frenos'], descripcion: ' Bloqueo ', urgencia: 'urgente' }),
      ),
    ).toEqual({ tipo: 'externa', partes: [], descripcion: 'Bloqueo', urgencia: 'urgente' })
    expect(cuerpo(con({ tipo: 'bus', partes: ['Frenos'], urgencia: 'normal' })).partes).toEqual([
      'Frenos',
    ])
  })
})
