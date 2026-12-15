import { describe, expect, it } from 'vitest'
import { cifrasCuadre, cifrasDetalle, cuadreInicial, cuadreQuery, detalleInicial, detalleQuery, diasEntre, errorRango, importe, seccionesCuadre, voucherInicial, voucherQuery } from './filtro.ts'
import { cifrasEncomienda, encomiendaQuery, errorEncomienda, esReporteEncomienda, filtroEncomiendaInicial, nombreArchivo, REPORTES_ENCOMIENDA, type FiltroEncomienda } from './encomienda.ts'
import type { OpcionesReporte, OpcionesReporteEncomienda } from './tipos.ts'

const opciones = (alcance = { estacion: null as number | null, empresa: null as number | null }): OpcionesReporte => ({
  hoy: '2026-10-03',
  estaciones: [{ id: 1, nombre: 'Guatemala', departamento: 'Guatemala' }],
  empresas: [{ id: 1, nombre: 'PIONERA' }],
  monedas: [
    { id: 2, sigla: 'USD', nombre: 'Dólar' },
    { id: 1, sigla: 'GTQ', nombre: 'Quetzal' },
  ],
  alcance,
})

describe('reportes de venta', () => {
  it('arranca en hoy, en GTQ y con la estación del usuario', () => {
    expect(cuadreInicial(opciones({ estacion: 1, empresa: null }))).toEqual({ fecha: '2026-10-03', estacion: 1, empresa: null, moneda: 'GTQ' })
  })

  it('serializa el cuadre y omite lo vacío', () => {
    const f = cuadreInicial(opciones())
    expect(cuadreQuery(f)).toBe('fecha=2026-10-03&moneda=GTQ')
    expect(cuadreQuery({ ...f, estacion: 1, empresa: 2 })).toBe('fecha=2026-10-03&estacion=1&empresa=2&moneda=GTQ')
    expect(cuadreQuery({ ...f, fecha: null })).toBeNull()
    expect(cuadreQuery({ ...f, moneda: null })).toBeNull()
  })

  it('el detalle usa un solo día cuando falta el segundo y manda solo los filtros activos', () => {
    const f = { ...detalleInicial(opciones()), desde: '2026-10-01', hasta: null }
    expect(detalleQuery(f)).toBe('desde=2026-10-01&hasta=2026-10-01')
    expect(detalleQuery({ ...f, hasta: '2026-10-03', autorizacion: ' 0123 ', soloReferencias: true })).toBe('desde=2026-10-01&hasta=2026-10-03&autorizacion=0123&soloReferencias=1')
    expect(detalleQuery({ ...f, desde: null })).toBeNull()
  })

  it('rechaza rangos de más de 62 días (ambos extremos incluidos) y al revés', () => {
    expect(diasEntre('2026-03-01', '2026-04-01')).toBe(31)
    expect(errorRango({ desde: '2026-08-01', hasta: '2026-10-01' })).toBeNull()
    expect(errorRango({ desde: '2026-08-01', hasta: '2026-10-02' })).toMatch(/62 días/)
    expect(errorRango({ desde: '2026-10-05', hasta: '2026-10-01' })).toMatch(/anterior/)
  })

  it('da formato a los importes', () => {
    expect(importe(2049500, 'GTQ')).toBe('GTQ 20,495.00')
    expect(importe(50, 'USD')).toBe('USD 0.50')
  })

  it('el cuadre de voucher usa el rango y omite lo vacío', () => {
    const f = voucherInicial(opciones({ estacion: 1, empresa: null }))
    expect(voucherQuery(f)).toBe('desde=2026-10-03&hasta=2026-10-03&estacion=1')
    expect(voucherQuery({ ...f, desde: '2026-10-11', hasta: null, empresa: 2 })).toBe('desde=2026-10-11&hasta=2026-10-11&estacion=1&empresa=2')
  })

  it('arma las cifras: lo recibido primero y lo anulado como alerta', () => {
    const r = { moneda: 'GTQ', ventas: 4, boletos: 6, recibido: 60000, anulado: 5000, facturado: 55000, usuarios: 1, salidas: 2, prepagados: 0, tarjetas: 1, anulados: 1 }
    expect(cifrasCuadre(r)[0]).toMatchObject({ etiqueta: 'Recibido', valor: 'GTQ 600.00', destacada: true })
    expect(cifrasCuadre(r).at(-1)).toMatchObject({ etiqueta: 'Anulado', alerta: true })
    expect(seccionesCuadre(r)).toEqual(['1 usuario', '2 salidas', '1 venta con tarjeta', '1 boleto anulado'])
    expect(cifrasDetalle({ cantidad: 3, conTarjeta: 0, sinFactura: 2, totales: [{ moneda: 'GTQ', cantidad: 3, total: 300 }] })).toContainEqual({ etiqueta: 'Sin número DTE', valor: 2, alerta: true })
  })
})

const OPCIONES: OpcionesReporteEncomienda = { hoy: '2026-10-19', estaciones: [], enclaves: [], empresas: [], alcance: { estacion: 4, empresa: null }, caja: true }
const base = (parcial: Partial<FiltroEncomienda> = {}): FiltroEncomienda => ({ ...filtroEncomiendaInicial(OPCIONES), ...parcial })

describe('reportes de encomiendas', () => {
  it('arranca en hoy con la estación del usuario', () => {
    expect(base()).toMatchObject({ desde: '2026-10-19', hasta: '2026-10-19', estacion: 4 })
  })

  it('cada reporte manda solo lo que usa', () => {
    const f = base({ empresa: 2, origen: 7, destino: 9, soloPorCobrar: true })
    expect(encomiendaQuery(REPORTES_ENCOMIENDA.cuadre, f)).toBe('desde=2026-10-19&estacion=4&empresa=2')
    expect(encomiendaQuery(REPORTES_ENCOMIENDA['detalle-general'], f)).toBe('desde=2026-10-19&hasta=2026-10-19&empresa=2&origen=7&destino=9&soloPorCobrar=1')
    expect(encomiendaQuery(REPORTES_ENCOMIENDA['pendientes-entrega'], f)).toBe('estacion=4&empresa=2&soloPorCobrar=1')
  })

  it('con el segundo día vacío, el rango es de un día', () => {
    expect(encomiendaQuery(REPORTES_ENCOMIENDA['detalle-factura'], base({ desde: '2026-10-03', hasta: null }))).toBe('desde=2026-10-03&hasta=2026-10-03&estacion=4')
  })

  it('valida la fecha y el tope del rango', () => {
    expect(errorEncomienda(REPORTES_ENCOMIENDA.cuadre, base({ desde: null }))).toBe('Elige la fecha.')
    expect(errorEncomienda(REPORTES_ENCOMIENDA['guia-interna'], base({ desde: '2026-07-01' }))).toMatch(/62 días/)
    expect(errorEncomienda(REPORTES_ENCOMIENDA['pendientes-entrega'], base({ desde: null }))).toBeNull()
    expect(encomiendaQuery(REPORTES_ENCOMIENDA.cuadre, base({ desde: null }))).toBeNull()
  })

  it('nombra el archivo por reporte y fechas', () => {
    expect(nombreArchivo('cuadre', base(), '2026-10-19')).toBe('encomiendas_cuadre_20261019')
    expect(nombreArchivo('detalle-general', base({ desde: '2026-10-01' }), '2026-10-19')).toBe('encomiendas_detalle_general_20261001_20261019')
    expect(nombreArchivo('pendientes-entrega', base(), '2026-10-19')).toBe('encomiendas_pendientes_entrega_20261019')
  })

  it('reconoce solo los reportes con formulario', () => {
    expect(esReporteEncomienda('cuadre')).toBe(true)
    expect(esReporteEncomienda('manifiesto')).toBe(false)
    expect(esReporteEncomienda('toString')).toBe(false)
  })

  it('arma las cifras de la vista previa', () => {
    const c = cifrasEncomienda('cuadre', { ingreso: 31000, facturado: 20000, facturadas: 2, cobrado: 11000, cobradas: 1, anuladas: 1 })
    expect(c[0]).toMatchObject({ etiqueta: 'Ingreso del día', valor: 'GTQ 310.00', destacada: true })
    expect(c.find((x) => x.etiqueta === 'Anuladas')).toMatchObject({ valor: 1, alerta: true })
    expect(cifrasEncomienda('pendientes-entrega', { masAntigua: 9 }).at(-1)).toMatchObject({ valor: '9 días', alerta: true })
  })
})
