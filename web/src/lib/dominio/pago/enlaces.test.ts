import { describe, expect, it } from 'vitest'
import { formularioInicial, problemaDelFormulario, solicitudEnlace } from './enlaces.ts'

describe('cobros por enlace', () => {
  it('por defecto: 1 hora, sin factura y, con factura, a consumidor final', () => {
    const f = formularioInicial(7)
    expect(problemaDelFormulario(f)).toBeNull()
    expect(solicitudEnlace(f)).toEqual({ empresa: 7, cantidad: 1, unidad: 'horas', factura: null })
    expect(solicitudEnlace({ ...f, facturar: true }).factura).toEqual({ nit: 'CF', nombre: 'Consumidor final', correo: null })
  })

  it('normaliza el NIT y limpia lo escrito', () => {
    const f = { ...formularioInicial(7), facturar: true, nit: ' 576937-k ', nombre: ' Empresa X ', correo: ' a@b.co ' }
    expect(problemaDelFormulario(f)).toBeNull()
    expect(solicitudEnlace(f).factura).toEqual({ nit: '576937K', nombre: 'Empresa X', correo: 'a@b.co' })
    expect(solicitudEnlace({ ...f, nit: '', nombre: '' }).factura?.nombre).toBe('Consumidor final')
  })

  it('dice qué falta', () => {
    const f = formularioInicial(7)
    expect(problemaDelFormulario({ ...f, empresa: null })).toMatch(/empresa/)
    expect(problemaDelFormulario({ ...f, cantidad: 0 })).toMatch(/entero/)
    expect(problemaDelFormulario({ ...f, cantidad: 1.5 })).toMatch(/entero/)
    expect(problemaDelFormulario({ ...f, cantidad: null })).toMatch(/entero/)
    expect(problemaDelFormulario({ ...f, facturar: true, nit: '1234567-1' })).toMatch(/NIT/)
    expect(problemaDelFormulario({ ...f, facturar: true, nit: '576937K', nombre: ' ' })).toMatch(/nombre/)
    expect(problemaDelFormulario({ ...f, facturar: true, correo: 'x@' })).toMatch(/correo/)
    // Sin factura, lo del titular no importa.
    expect(problemaDelFormulario({ ...f, nit: '1234567-1', correo: 'x@' })).toBeNull()
  })
})
