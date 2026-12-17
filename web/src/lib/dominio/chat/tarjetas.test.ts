import { describe, expect, it } from 'vitest'
import { agruparAdjuntos, cuerpoTarjeta, tipoTarjeta } from './tarjetas.ts'
import type { Adjunto } from './tipos.ts'

const adj = (tipo: string, id: number, datos: Adjunto['datos'] = { titulo: `${tipo} ${id}` }): Adjunto => ({ tipo, id, estado: 'ok', datos })

describe('tipoTarjeta', () => {
  it('lleva cada tipo a su pantalla y los desconocidos a su formulario', () => {
    expect(tipoTarjeta('BoletoAsiento').destino({ tipo: 'BoletoAsiento', id: 5 })).toBe('/boletos?id=5')
    expect(tipoTarjeta('Salida').destino({ tipo: 'Salida', id: 9 })).toBe('/salidas?ver=9')
    expect(tipoTarjeta('Bus').destino({ tipo: 'Bus', id: 3 })).toBe('/form/bus/3')
    const otro = tipoTarjeta('TarifaEspecial')
    expect(otro.nombre).toBe('Tarifa Especial')
    expect(otro.destino({ tipo: 'TarifaEspecial', id: 2 })).toBe('/form/tarifa-especial/2')
  })
})

describe('cuerpoTarjeta', () => {
  it('arma el boleto con su trayecto y omite lo que falta', () => {
    const c = cuerpoTarjeta(adj('BoletoAsiento', 1, { titulo: 'B1', estado: 'chequeado', asiento: 12, trayecto: { origen: 'Flores', destino: 'Guatemala' }, cliente: null, salida: null }))
    expect(c.titulo).toBe('Flores → Guatemala')
    expect(c.estado).toBe('Chequeado')
    expect(c.filas).toEqual([{ etiqueta: 'Asiento', valor: '12' }])
  })

  it('suma vendidos y apartados en la ocupación de una salida', () => {
    const c = cuerpoTarjeta(adj('Salida', 4, { titulo: 'Flores → Guatemala', estado: 'abordando', bus: { codigo: 'B-12' }, resumen: { vendidos: 30, reservados: 2, asientos: 40 } }))
    expect(c.estado).toBe('Abordando')
    expect(c.ocupacion).toEqual({ vendidos: 32, capacidad: 40 })
    expect(c.filas.map((f) => f.etiqueta)).toEqual(['Bus'])
  })

  it('deja el título solo en los tipos sin vista propia', () => {
    expect(cuerpoTarjeta(adj('Cliente', 8, { titulo: 'Ana' }))).toEqual({ titulo: 'Ana', estado: null, filas: [], ocupacion: null })
    expect(cuerpoTarjeta({ tipo: 'Cliente', id: 8, estado: 'ok', datos: null }).titulo).toBe('#8')
  })
})

describe('agruparAdjuntos', () => {
  it('agrupa por tipo en orden de aparición', () => {
    const g = agruparAdjuntos([adj('Salida', 1), adj('BoletoAsiento', 2), adj('Salida', 3)])
    expect(g.map((x) => [x.tipo, x.adjuntos.map((a) => a.id)])).toEqual([
      ['Salida', [1, 3]],
      ['BoletoAsiento', [2]],
    ])
  })
})
