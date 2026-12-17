import { describe, expect, it } from 'vitest'
import { itemsDeLote, resumenLote } from '#lib/dominio/boleto/lote.ts'
import type { BoletoFila } from '#lib/dominio/boleto/types.ts'

function boleto(id: number, cambios: Partial<BoletoFila> = {}): BoletoFila {
  return {
    id,
    estado: 'emitido',
    fecha: '2026-10-11T18:00:00-06:00',
    salidaId: 5,
    salidaEstado: 'programada',
    empresa: 'FDN',
    asiento: id,
    clase: 'A',
    documento: { tipo: 'factura', serie: 'ABC', numero: 123 },
    ruta: 'RUT001 - Guatemala - Flores',
    sube: 'Guatemala',
    baja: 'Flores',
    clienteDocumento: null,
    clienteBoleto: null,
    tipoPago: 'Efectivo',
    precio: null,
    sinCobro: false,
    canal: 'estacion',
    ventaId: 9,
    ventaConfirmada: true,
    reasignadoDe: null,
    referenciaExterna: null,
    autorizacion: null,
    creada: null,
    usuario: null,
    estacion: null,
    acciones: { chequear: null, cancelar: null, revertir: null, anular: null, reasignar: null },
    ...cambios,
  }
}
const cliente = (email: string | null) => ({ id: 1, nombre: 'Ana', documento: null, email })

describe('cola de una acción sobre varios boletos', () => {
  it('un boleto por línea, en el orden de la selección', () => {
    const items = itemsDeLote('cancelar', [boleto(7), boleto(3)])
    expect(items.map((it) => it.clave)).toEqual(['7', '3'])
    expect(items[0]).toMatchObject({ titulo: 'Boleto 7 · asiento 7', correo: '' })
    expect(items[0]!.detalle).toContain('Guatemala → Flores')
  })

  it('por correo, una línea por venta con la dirección del pasajero o del cliente', () => {
    const items = itemsDeLote('correo', [boleto(1, { clienteDocumento: cliente('doc@x.gt') }), boleto(2, { ventaId: 4 }), boleto(3, { clienteBoleto: cliente('ana@x.gt') })])
    expect(items.map((it) => [it.clave, it.boletos.map((b) => b.id), it.correo])).toEqual([
      ['venta-9', [1, 3], 'doc@x.gt'],
      ['venta-4', [2], ''],
    ])
    expect(items[0]!.titulo).toBe('Venta 9 · boletos 1, 3')
    expect(items[1]!.titulo).toBe('Venta 4 · boleto 2')
  })

  it('resume lo hecho y lo que falló', () => {
    expect(resumenLote('cancelar', 3, 0)).toBe('3 boletos cancelados')
    expect(resumenLote('chequear', 1, 1)).toBe('1 boleto chequeado; 1 no se pudo')
    expect(resumenLote('correo', 0, 2)).toBe('Ningún correo enviado; 2 no se pudieron')
  })
})
