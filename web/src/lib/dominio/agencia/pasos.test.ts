import { describe, expect, it } from 'vitest'
import { pasoDeVenta, pasosDeVenta } from './pasos.ts'

describe('pasos de una venta de agencia', () => {
  it('solo ida: salida, asientos y cliente', () => {
    expect(pasosDeVenta(false)).toEqual(['Salida', 'Asientos', 'Cliente'])
    expect(pasoDeVenta('/agencia', null, false)).toBe(0)
    expect(pasoDeVenta('/agencia/asientos', 'ida', false)).toBe(1)
    expect(pasoDeVenta('/agencia/detalle', null, false)).toBe(2)
  })

  it('ida y vuelta: el regreso es el tercer paso, con su lista y sus asientos', () => {
    expect(pasosDeVenta(true)).toHaveLength(4)
    expect(pasoDeVenta('/agencia/asientos', 'ida', true)).toBe(1)
    expect(pasoDeVenta('/agencia/regreso', null, true)).toBe(2)
    expect(pasoDeVenta('/agencia/asientos', 'regreso', true)).toBe(2)
    expect(pasoDeVenta('/agencia/detalle', null, true)).toBe(3)
  })

  it('el resultado y las otras pestañas no son pasos', () => {
    expect(pasoDeVenta('/agencia/resultado', null, true)).toBeNull()
    expect(pasoDeVenta('/agencia/ventas', null, false)).toBeNull()
    expect(pasoDeVenta('/agencia/deposito', null, false)).toBeNull()
    expect(pasoDeVenta('/agencia/rutas', null, false)).toBeNull()
    expect(pasoDeVenta('/chat', null, false)).toBeNull()
  })
})
