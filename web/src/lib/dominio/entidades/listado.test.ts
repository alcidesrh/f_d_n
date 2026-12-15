import { describe, expect, it } from 'vitest'
import type { EntitySchema, EntityFieldSchema } from './tipos.ts'
import { aFiltrosDelServidor, argsDeFiltro, columnasDe, entidadDeSlug, opcionesDelListado, ordenParaPedir, siguienteOrden, slugDeEntidad, textoDeCelda, tituloDeColumna } from './listado.ts'

const campo = (name: string, namedType: string, o: Partial<EntityFieldSchema> = {}): EntityFieldSchema => ({
  name, type: namedType, namedType, kind: 'SCALAR', required: false, isList: false, isRelation: false, isSubcollection: false, enumValues: [], ...o,
})
const arg = (name: string) => ({ name, type: 'String', namedType: 'String', required: false, isList: false })

const bus: EntitySchema = {
  name: 'Bus', slug: 'bus', queryItem: 'bus', queryCollection: 'buses', collectionKind: 'page-connection', collectionType: null, paginationType: null,
  orderInput: 'BusFilter_order', orderFields: ['id', 'placa', 'createdAt'], itemArgs: [], collectionArgs: [],
  filterArgs: [arg('placa'), arg('createdAt_after'), arg('createdAt_before'), arg('empresa'), arg('servicios_list'), arg('activo'), arg('_combinar'), arg('nombre_contains')],
  fields: [
    campo('id', 'ID'), campo('placa', 'String'), campo('nombre', 'String'), campo('createdAt', 'DateTime'), campo('activo', 'Boolean'), campo('asientos', 'Int'),
    campo('empresa', 'Empresa', { kind: 'OBJECT', isRelation: true }), campo('servicios', 'Servicio', { kind: 'OBJECT', isRelation: true, isList: true }),
  ],
  scalarFields: ['id', 'placa', 'nombre', 'createdAt', 'activo', 'asientos'], relations: [], subcollections: [],
  create: { kind: 'create', field: 'createBus', inputType: '', payloadType: '', returnsField: 'bus', inputFields: [] }, update: null, delete: null,
}

describe('columnas del listado', () => {
  it('sin configuración, los campos hoja menos id', () => {
    expect(columnasDe(bus, []).map((c) => c.campo)).toEqual(['placa', 'nombre', 'createdAt', 'activo', 'asientos'])
  })
  it('con configuración, las visibles en su orden, y solo las que la entidad tiene', () => {
    const cols = columnasDe(bus, [
      { field: 'empresa', position: 2, filterable: true },
      { field: 'placa', position: 1, label: 'Placa del bus', filterable: true },
      { field: 'nombre', visible: false },
      { field: 'borrado', position: 0 },
    ])
    expect(cols.map((c) => c.campo)).toEqual(['placa', 'empresa'])
    expect(cols[0]).toMatchObject({ titulo: 'Placa del bus', ordenable: true, filtrable: true, tipo: 'texto' })
    expect(cols[1]).toMatchObject({ titulo: 'Empresa', ordenable: false, tipo: 'relacion', destino: 'Empresa' })
  })
  it('título legible del nombre del campo', () => {
    expect(tituloDeColumna({ field: 'fechaSalida' })).toBe('Fecha salida')
    expect(tituloDeColumna({ field: 'fechaSalida', label: 'fechaSalida' })).toBe('Fecha salida')
  })
})

describe('filtros', () => {
  it('resuelve el argumento de cada columna', () => {
    expect(argsDeFiltro(bus, 'placa').unico).toBe('placa')
    expect(argsDeFiltro(bus, 'nombre').unico).toBe('nombre_contains')
    expect(argsDeFiltro(bus, 'servicios').lista).toBe('servicios_list')
    expect(argsDeFiltro(bus, 'createdAt')).toMatchObject({ desde: 'createdAt_after', hasta: 'createdAt_before' })
    expect(argsDeFiltro(bus, 'asientos')).toEqual({ unico: null, lista: null, desde: null, hasta: null })
  })
  it('arma los argumentos del servidor, con el día de hasta completo y OR si se pide', () => {
    expect(
      aFiltrosDelServidor(bus, { placa: 'P-1', activo: 'true', servicios: '/api/servicios/1', createdAt: { desde: '2026-01-01', hasta: '2026-01-31' }, nombre: '' }, 'o'),
    ).toEqual({ placa: 'P-1', activo: true, servicios_list: ['/api/servicios/1'], createdAt_after: '2026-01-01', createdAt_before: '2026-01-31T23:59', _combinar: 'or' })
    expect(aFiltrosDelServidor(bus, { placa: 'P-1' }, 'o')).toEqual({ placa: 'P-1' })
  })
})

describe('orden', () => {
  it('cicla ascendente, descendente y sin orden', () => {
    expect(siguienteOrden([], 'placa')).toEqual([{ placa: 'ASC' }])
    expect(siguienteOrden([{ placa: 'ASC' }], 'placa')).toEqual([{ placa: 'DESC' }])
    expect(siguienteOrden([{ placa: 'DESC' }], 'placa')).toEqual([])
  })
  it('descarta campos no ordenables y desempata por id', () => {
    expect(ordenParaPedir(bus, [{ createdAt: 'DESC' }])).toEqual([{ createdAt: 'DESC' }, { id: 'DESC' }])
    expect(ordenParaPedir(bus, [{ nombre: 'ASC' }])).toEqual([])
  })
})

describe('celdas', () => {
  it('lee relaciones, ids, fechas y listas', () => {
    const fila = { id: '/api/buses/12', empresa: { id: '/api/empresas/1', label: 'FDN' }, servicios: [{ label: 'Pullman' }, { label: 'Ejecutivo' }], createdAt: '2026-03-05T14:07:00-06:00' }
    expect(textoDeCelda(bus, fila, 'id')).toBe('12')
    expect(textoDeCelda(bus, fila, 'empresa')).toBe('FDN')
    expect(textoDeCelda(bus, fila, 'servicios')).toBe('Pullman, Ejecutivo')
    expect(textoDeCelda(bus, fila, 'createdAt')).toMatch(/^05\/03\/2026 \d\d:07$/)
  })
})

describe('opciones del listado', () => {
  it('recorta por lo que la entidad expone y el permiso', () => {
    expect(opcionesDelListado(bus, null, { editar: true, eliminar: true })).toEqual({ crear: true, editar: false, eliminar: false })
    expect(opcionesDelListado(bus, { create: false }, { editar: true, eliminar: true }).crear).toBe(false)
    expect(opcionesDelListado(bus, null, { editar: false, eliminar: false }).crear).toBe(false)
  })
})

it('slugs de entidad', () => {
  expect(slugDeEntidad('BoletoAsiento')).toBe('boleto-asiento')
  expect(entidadDeSlug('boleto-asiento')).toBe('BoletoAsiento')
  expect(entidadDeSlug('boleto_tarifa')).toBe('BoletoTarifa')
  expect(entidadDeSlug('Bus')).toBe('Bus')
})
