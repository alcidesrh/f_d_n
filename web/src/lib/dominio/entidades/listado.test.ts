import { describe, expect, it } from 'vitest'
import type { EntitySchema, EntityFieldSchema } from './tipos.ts'
import { aFiltrosDelServidor, anchoDeColumna, argsDeFiltro, columnasDe, entidadDeSlug, filtrosYOrdenVigentes, opcionesDelListado, ordenParaPedir, siguienteOrden, slugDeEntidad, textoDeCelda, tituloDeColumna } from './listado.ts'

const campo = (name: string, namedType: string, o: Partial<EntityFieldSchema> = {}): EntityFieldSchema => ({
  name, type: namedType, namedType, kind: 'SCALAR', required: false, isList: false, isRelation: false, isSubcollection: false, enumValues: [], ...o,
})
const arg = (name: string) => ({ name, type: 'String', namedType: 'String', kind: 'SCALAR', required: false, isList: false, isRelation: false, enumValues: [] })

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
      { field: 'placa', position: 1, label: 'Placa del bus', filterable: true, sortable: true },
      { field: 'nombre', visible: false },
      { field: 'borrado', position: 0 },
    ])
    expect(cols.map((c) => c.campo)).toEqual(['placa', 'empresa'])
    expect(cols[0]).toMatchObject({ titulo: 'Placa del bus', ordenable: true, filtrable: true, tipo: 'texto' })
    expect(cols[1]).toMatchObject({ titulo: 'Empresa', ordenable: false, tipo: 'relacion', destino: 'Empresa' })
  })
  it('ordenar y filtrar solo lo marcado en la configuración, como el listado anterior', () => {
    const cols = columnasDe(bus, [
      { field: 'placa', position: 1, sortable: true, filterable: true },
      { field: 'nombre', position: 2, sortable: null, filterable: null },
      { field: 'asientos', position: 3, sortable: false, filterable: false },
    ])
    expect(cols.map((c) => [c.campo, c.ordenable, c.filtrable])).toEqual([
      ['placa', true, true],
      ['nombre', false, false],
      ['asientos', false, false],
    ])
  })
  it('autocompletar solo en relaciones marcadas', () => {
    const cols = columnasDe(bus, [
      { field: 'empresa', position: 1, filterable: true, autocomplete: true },
      { field: 'placa', position: 2, autocomplete: true },
    ])
    expect(cols.map((c) => c.autocompletar)).toEqual([true, false])
  })
  it('la vista pierde filtros y orden de columnas que ya no se filtran ni ordenan', () => {
    const cols = columnasDe(bus, [
      { field: 'placa', position: 1, sortable: true, filterable: true },
      { field: 'nombre', position: 2 },
    ])
    expect(filtrosYOrdenVigentes(cols, { placa: 'P-1', nombre: 'x' }, [{ nombre: 'ASC' }])).toEqual({ filtros: { placa: 'P-1' }, orden: [] })
    expect(filtrosYOrdenVigentes(cols, {}, [{ placa: 'DESC' }]).orden).toEqual([{ placa: 'DESC' }])
  })
  it('ancho de la columna: presets y longitudes; fracción o nada, flexible', () => {
    expect(anchoDeColumna('md')).toBe('13rem')
    expect(anchoDeColumna('160px')).toBe('160px')
    expect(anchoDeColumna('2fr')).toBeUndefined()
    expect(anchoDeColumna(null)).toBeUndefined()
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

describe('edición en línea, densidad y selección', () => {
  const conUpdate: EntitySchema = {
    ...bus,
    update: { kind: 'update', field: 'updateBus', inputType: '', payloadType: '', returnsField: 'bus', inputFields: [arg('placa'), arg('servicios'), arg('empresa')] },
  }
  it('editable solo si lo configuran y la mutación acepta el campo', () => {
    const cols = columnasDe(conUpdate, [
      { field: 'placa', position: 1, editable: true },
      { field: 'nombre', position: 2, editable: true },
      { field: 'servicios', position: 3, editable: true },
      { field: 'empresa', position: 4 },
    ])
    expect(cols.map((c) => c.editable)).toEqual([true, false, false, false])
    expect(columnasDe(bus, [{ field: 'placa', editable: true }])[0]!.editable).toBe(false)
  })
  it('densidad configurada', async () => {
    const { densidadDe } = await import('./listado.ts')
    expect(densidadDe({ density: 'compact' })).toBe('compacta')
    expect(densidadDe(null)).toBe('normal')
  })
  it('la selección necesita algo que hacer y se puede apagar', async () => {
    const { capacidadesDelListado } = await import('./listado.ts')
    expect(capacidadesDelListado(null, true)).toEqual({ seleccionar: true, editarEnLinea: true })
    expect(capacidadesDelListado({ selectable: false, inlineEdit: false }, true)).toEqual({ seleccionar: false, editarEnLinea: false })
    expect(capacidadesDelListado(null, false).seleccionar).toBe(false)
  })
  it('compara y prepara el valor de una celda', async () => {
    const { mismoValorDeCelda, valorEditado } = await import('./listado.ts')
    expect(mismoValorDeCelda('', null)).toBe(true)
    expect(mismoValorDeCelda({ id: '/api/empresas/3' }, '/api/empresas/3')).toBe(true)
    expect(mismoValorDeCelda('2026-01-02T10:00:00+00:00', '2026-01-02')).toBe(true)
    expect(mismoValorDeCelda('A', 'B')).toBe(false)
    expect(valorEditado(bus, 'asientos', '42')).toBe(42)
    expect(valorEditado(bus, 'empresa', { id: '/api/empresas/3', label: 'X' })).toBe('/api/empresas/3')
    expect(valorEditado(bus, 'createdAt', '2026-01-02T10:00')).toBe('2026-01-02')
    expect(valorEditado(bus, 'placa', '')).toBeNull()
  })
})
