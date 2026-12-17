import { describe, expect, it } from 'vitest'
import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
import {
  cambiados,
  colocar,
  inicial,
  mover,
  pedido,
  pendientes,
  porPosicion,
  ventasPartidas,
  ventasQueCambian,
} from './plan.ts'
import type { BoletoTraslado, LadoTraslado, TramoTraslado, VistaTraslado } from './types.ts'

const asiento = (
  id: number,
  numero: number,
  fila: number,
  columna: number,
  planta = 1,
): AsientoCroquis => ({ tipo: 'asiento', id, numero, clase: 'A', planta, fila, columna })

const boleto = (
  id: number,
  salida: number,
  asiento: number,
  tramos: Record<string, TramoTraslado | null>,
): BoletoTraslado => ({
  id,
  salida,
  asiento,
  numero: 0,
  pasajero: `P${id}`,
  documento: null,
  trayecto: 'A → C',
  estado: 'emitido',
  canal: 'estacion',
  venta: 1,
  legado: false,
  tramos,
})

const lado = (
  salidaId: number,
  croquis: AsientoCroquis[],
  boletos: BoletoTraslado[] = [],
  reservas: LadoTraslado['reservas'] = [],
  empresa = 1,
): LadoTraslado => ({
  salida: null,
  salidaId,
  empresa: { id: empresa, nombre: `E${empresa}` },
  bus: {
    id: salidaId * 10,
    codigo: `B${salidaId}`,
    matricula: null,
    empresaId: 1,
    croquisId: null,
    claseId: null,
  },
  croquis,
  boletos,
  reservas,
})

/** Bus de 2 filas × 2 columnas: 1 2 / 3 4. */
const cuatro = (base: number) => [
  asiento(base + 1, 1, 1, 1),
  asiento(base + 2, 2, 1, 2),
  asiento(base + 3, 3, 2, 1),
  asiento(base + 4, 4, 2, 2),
]

describe('traslado: cambio de bus', () => {
  // Bus nuevo de una sola fila más ancha: 1 2 3 (sin la fila 2).
  const nuevo = [asiento(201, 1, 1, 1), asiento(202, 2, 1, 2), asiento(203, 3, 1, 3)]
  const v: VistaTraslado = {
    modo: 'bus',
    origen: lado(1, cuatro(100), [
      boleto(1, 1, 101, { '1': [0, 3] }),
      boleto(2, 1, 103, { '1': [0, 3] }),
      boleto(3, 1, 104, { '1': [0, 3] }),
    ]),
    destino: lado(1, nuevo),
    choque: null,
    sincronizacion: false,
  }

  it('pasa por posición y, sin asiento en esa posición, al más cercano libre', () => {
    const p = porPosicion(v, inicial(v))
    expect(p.conflictos).toEqual([])
    expect(p.plan.get(1)).toEqual({ lado: 'destino', asiento: 201 }) // misma posición
    expect(p.plan.get(2)).toEqual({ lado: 'destino', asiento: 202 }) // (2,1) no existe: el más cercano libre
    expect(p.plan.get(3)).toEqual({ lado: 'destino', asiento: 203 })
    expect(pendientes(v, p.plan)).toEqual([])
  })

  it('sin lugar suficiente quedan en conflicto y pendientes', () => {
    const chico = { ...v, destino: lado(1, [asiento(201, 1, 1, 1)]) }
    const p = porPosicion(chico, inicial(chico))
    expect(p.movidos).toEqual([1])
    expect(p.conflictos).toEqual([2, 3])
    expect(pendientes(chico, p.plan).map((b) => b.id)).toEqual([2, 3])
  })

  it('el pedido lleva el bus y todos los boletos', () => {
    const p = porPosicion(v, inicial(v))
    expect(pedido(v, p.plan)).toEqual({
      bus: 10,
      movimientos: [
        { boleto: 1, asiento: 201, salida: 1 },
        { boleto: 2, asiento: 202, salida: 1 },
        { boleto: 3, asiento: 203, salida: 1 },
      ],
    })
  })

  it('mover solo los seleccionados', () => {
    const p = porPosicion(v, inicial(v), [3])
    expect(p.movidos).toEqual([3])
    expect(cambiados(v, p.plan).map((b) => b.id)).toEqual([3])
  })
})

describe('traslado: pasar pasajeros a otra salida', () => {
  // Salida 2 con su propio bus y un boleto en el asiento 1 de A→B (tramo [0, 1]).
  const v: VistaTraslado = {
    modo: 'salida',
    origen: lado(1, cuatro(100), [
      boleto(1, 1, 101, { '1': [0, 2], '2': [0, 2] }),
      boleto(2, 1, 102, { '1': [1, 2], '2': [1, 2] }),
      boleto(3, 1, 103, { '1': [0, 2], '2': null }),
    ]),
    destino: lado(
      2,
      cuatro(300),
      [boleto(9, 2, 301, { '1': [0, 1], '2': [0, 1] })],
      [{ asiento: 304, sube: 0, baja: 2 }],
    ),
    choque: null,
    sincronizacion: false,
  }

  it('la posición ocupada es conflicto; la libre en otro tramo no; sin ruta, conflicto', () => {
    const p = porPosicion(v, inicial(v))
    expect(p.movidos).toEqual([2]) // asiento 2: libre
    expect(p.conflictos).toEqual([1, 3]) // 1: el asiento 1 está ocupado en [0,1]; 3: no viaja en la salida 2
  })

  it('un tramo que no se solapa comparte asiento', () => {
    const r = mover(v, inicial(v), [2], { lado: 'destino', asiento: 301 })
    expect(r.ok).toBe(true)
  })

  it('la reserva web ocupa su asiento', () => {
    const r = mover(v, inicial(v), [2], { lado: 'destino', asiento: 304 })
    expect(r.ok).toBe(false)
  })

  it('soltar sobre un ocupado intercambia los lugares', () => {
    const r = colocar(v, inicial(v), [1], { lado: 'destino', asiento: 301 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.plan.get(1)).toEqual({ lado: 'destino', asiento: 301 })
    expect(r.plan.get(9)).toEqual({ lado: 'origen', asiento: 101 })
    expect(pedido(v, r.plan)).toEqual({
      salida: 2,
      movimientos: [
        { boleto: 1, asiento: 301, salida: 2 },
        { boleto: 9, asiento: 101, salida: 1 },
      ],
    })
  })

  it('no intercambia si uno no viaja en la otra salida', () => {
    const r = colocar(v, inicial(v), [3], { lado: 'destino', asiento: 301 })
    expect(r.ok).toBe(false)
  })
})

describe('traslado: a una salida de otra empresa', () => {
  // Venta 1: boletos 1 y 2; venta 2: boleto 3. La salida 2 es de la empresa 2.
  const conVenta = (b: BoletoTraslado, venta: number) => ({ ...b, venta })
  const v: VistaTraslado = {
    modo: 'salida',
    origen: lado(1, cuatro(100), [
      conVenta(boleto(1, 1, 101, { '1': [0, 2], '2': [0, 2] }), 1),
      conVenta(boleto(2, 1, 102, { '1': [0, 2], '2': [0, 2] }), 1),
      conVenta(boleto(3, 1, 103, { '1': [0, 2], '2': [0, 2] }), 2),
    ]),
    destino: lado(2, cuatro(300), [], [], 2),
    choque: null,
    sincronizacion: false,
  }

  it('una venta no queda repartida entre las dos empresas', () => {
    const r = mover(v, inicial(v), [1], { lado: 'destino', asiento: 301 })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(ventasPartidas(v, r.plan)).toEqual([1])
    expect(ventasQueCambian(v, r.plan)).toEqual([1])
  })

  it('la venta entera pasa y se factura de nuevo', () => {
    const p = porPosicion(v, inicial(v), [1, 2])
    expect(ventasPartidas(v, p.plan)).toEqual([])
    expect(ventasQueCambian(v, p.plan)).toEqual([1])
  })

  it('en la misma empresa no hay nada que facturar de nuevo', () => {
    const misma = { ...v, destino: lado(2, cuatro(300)) }
    const r = mover(misma, inicial(misma), [1], { lado: 'destino', asiento: 301 })
    expect(r.ok && ventasPartidas(misma, r.plan)).toEqual([])
    expect(r.ok && ventasQueCambian(misma, r.plan)).toEqual([])
  })
})
