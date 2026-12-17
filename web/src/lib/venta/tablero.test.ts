import { describe, expect, it } from 'vitest'
import type { SalidaResumen } from '#lib/dominio/venta/types.ts'
import { salidasPorDia } from './tablero.ts'

const s = (id: number, salida: string, sube?: string) => ({ id, salida, viaje: sube ? { sube: { id: 9, hora: sube }, baja: { id: 8, hora: null } } : undefined }) as unknown as SalidaResumen

describe('salidasPorDia', () => {
  it('agrupa por el día en que sube el pasajero, cada día una sola vez', () => {
    // Pedidas por la hora en la parada: el bus 2 salió el 16 a las 10 p. m. y pasa el 17 a la 1 a. m.
    const dias = salidasPorDia([s(1, '2026-12-16T20:00:00-06:00', '2026-12-16T23:30:00-06:00'), s(2, '2026-12-16T22:00:00-06:00', '2026-12-17T01:00:00-06:00'), s(3, '2026-12-16T21:00:00-06:00', '2026-12-16T23:50:00-06:00'), s(4, '2026-12-17T06:00:00-06:00')])
    expect(dias.map((d) => [d.dia, d.salidas.map((x) => x.id)])).toEqual([
      ['2026-12-16', [1, 3]],
      ['2026-12-17', [2, 4]],
    ])
  })
})
