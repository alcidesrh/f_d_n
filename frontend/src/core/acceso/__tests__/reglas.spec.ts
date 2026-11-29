import { describe, expect, it } from 'vitest'
import { agruparCatalogo, cambiosDeCapacidades, debeElegirEstacion, describirAmbito, enTodasLasEmpresas, puedeEntrar, recursoDeRuta, tiene } from '../reglas'
import type { DefinicionCapacidad, MiAcceso, RecursoDeRuta } from '../tipos'

const acceso = (cambios: Partial<MiAcceso> = {}): MiAcceso => ({
  usuario: { id: 1, username: 'u' },
  sistema: false,
  capacidades: { 'venta.vender': [{ empresas: [1], estaciones: [3], agencia: null }] },
  recursos: { Bus: { ver: true, editar: false, eliminar: false }, Enclave: { ver: true, editar: false, eliminar: false } },
  agencia: null,
  estacionTrabajo: null,
  estaciones: [],
  huella: 'h',
  ...cambios,
})

describe('tiene', () => {
  it('con una capacidad, o cualquiera de varias', () => {
    expect(tiene(acceso(), 'venta.vender')).toBe(true)
    expect(tiene(acceso(), 'boleto.anular')).toBe(false)
    expect(tiene(acceso(), ['boleto.anular', 'venta.vender'])).toBe(true)
  })

  it('sin exigencia sí; sin acceso cargado no', () => {
    expect(tiene(acceso(), undefined)).toBe(true)
    expect(tiene(null, 'venta.vender')).toBe(false)
  })

  it('una capacidad sin ámbitos no cuenta', () => {
    expect(tiene(acceso({ capacidades: { 'venta.vender': [] } }), 'venta.vender')).toBe(false)
  })
})

describe('enTodasLasEmpresas', () => {
  it('basta un ámbito sin empresas concretas', () => {
    const capacidades = { 'tarifa.editar': [{ empresas: [1], estaciones: null, agencia: null }, { empresas: null, estaciones: [3], agencia: null }] }
    expect(enTodasLasEmpresas(acceso({ capacidades }), 'tarifa.editar')).toBe(true)
  })

  it('con empresas concretas, sin la capacidad o sin acceso, no', () => {
    expect(enTodasLasEmpresas(acceso(), 'venta.vender')).toBe(false)
    expect(enTodasLasEmpresas(acceso(), 'tarifa.editar')).toBe(false)
    expect(enTodasLasEmpresas(null, 'tarifa.editar')).toBe(false)
  })
})

describe('puedeEntrar', () => {
  const lista: RecursoDeRuta = { parametro: 'entity', operacion: 'ver', selector: 'config.editar' }
  const formulario: RecursoDeRuta = { parametro: 'entity', operacion: 'editar', registro: 'id' }

  it('exige la capacidad de la ruta', () => {
    expect(puedeEntrar(acceso(), { meta: { capacidad: 'venta.vender' } })).toBe(true)
    expect(puedeEntrar(acceso(), { meta: { capacidad: 'salida.ver' } })).toBe(false)
    expect(puedeEntrar(acceso(), { meta: {} })).toBe(true)
  })

  it('en el CRUD genérico, lo que pide `meta.recurso` sobre la entidad del parámetro', () => {
    expect(puedeEntrar(acceso(), { params: { entity: 'bus' }, meta: { recurso: lista } })).toBe(true)
    expect(puedeEntrar(acceso(), { params: { entity: 'usuario' }, meta: { recurso: lista } })).toBe(false)
    expect(puedeEntrar(acceso(), { params: { entity: 'bus', id: '5' }, meta: { recurso: formulario } })).toBe(true)
    expect(puedeEntrar(acceso(), { params: { entity: 'bus' }, meta: { recurso: formulario } })).toBe(false)
  })

  it('sin la entidad es el selector y exige su capacidad', () => {
    expect(puedeEntrar(acceso(), { params: {}, meta: { recurso: lista } })).toBe(false)
    expect(puedeEntrar(acceso({ capacidades: { 'config.editar': [{ empresas: null, estaciones: null, agencia: null }] } }), { params: {}, meta: { recurso: lista } })).toBe(true)
  })

  it('kebab de la URL a la entidad', () => {
    expect(recursoDeRuta('bus-clase')).toBe('BusClase')
    expect(recursoDeRuta('boleto_tarifa')).toBe('BoletoTarifa')
  })
})

describe('debeElegirEstacion', () => {
  const tres = [
    { id: 3, nombre: 'Cobán', departamento: null },
    { id: 4, nombre: 'Petén', departamento: null },
  ]

  it('si solo opera en estaciones concretas y no tiene una', () => {
    expect(debeElegirEstacion(acceso({ estaciones: tres }))).toBe(true)
    expect(debeElegirEstacion(acceso({ estaciones: tres, estacionTrabajo: tres[0]! }))).toBe(false)
  })

  it('no a quien tiene todas las estaciones ni a una agencia', () => {
    const oficina = acceso({ estaciones: tres, capacidades: { 'reporte.ventas': [{ empresas: [1], estaciones: null, agencia: null }] } })
    expect(debeElegirEstacion(oficina)).toBe(false)
    expect(debeElegirEstacion(acceso({ estaciones: tres, agencia: { id: 1, nombre: 'A' } }))).toBe(false)
  })
})

describe('agruparCatalogo', () => {
  const c = (codigo: string, area: string, recurso: string | null = null, operacion: DefinicionCapacidad['operacion'] = null): DefinicionCapacidad => ({
    codigo,
    nombre: recurso ? `Buses: ${operacion}` : codigo,
    area,
    dimensiones: [],
    limites: [],
    recurso,
    operacion,
  })

  it('las del dominio como casillas y las del CRUD como filas por entidad', () => {
    const grupos = agruparCatalogo([c('salida.ver', 'Salidas'), c('bus.ver', 'Flota', 'Bus', 'ver'), c('bus.editar', 'Flota', 'Bus', 'editar')])

    expect(grupos.map((g) => g.area)).toEqual(['Salidas', 'Flota'])
    expect(grupos[1]!.recursos).toHaveLength(1)
    expect(grupos[1]!.recursos[0]!.nombre).toBe('Buses')
    expect(grupos[1]!.recursos[0]!.editar?.codigo).toBe('bus.editar')
    expect(grupos[1]!.recursos[0]!.eliminar).toBeUndefined()
  })
})

describe('describirAmbito', () => {
  const nombres = { empresas: new Map([[1, 'FDN']]), estaciones: new Map([[3, 'Cobán']]) }

  it('nombra empresas y estaciones, o "todas"', () => {
    expect(describirAmbito({ empresas: [1], estaciones: null }, nombres)).toBe('FDN · todas las estaciones')
    expect(describirAmbito({ empresas: null, estaciones: [3] }, nombres)).toBe('Todas las empresas · Cobán')
    expect(describirAmbito({ empresas: [], estaciones: [3] }, nombres)).toBe('Ninguna empresa · Cobán')
    expect(describirAmbito({ empresas: null, estaciones: null, agencia: 7 }, { ...nombres, agencia: 'Belice' })).toBe('Agencia Belice')
  })
})

describe('cambiosDeCapacidades', () => {
  it('lo agregado y lo quitado', () => {
    expect(cambiosDeCapacidades(['a', 'b'], ['b', 'c'])).toEqual({ agregadas: ['c'], quitadas: ['a'] })
  })
})
