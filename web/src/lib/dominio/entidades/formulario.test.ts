import { describe, expect, it } from 'vitest'
import type { EntitySchema, SchemaInputField } from './tipos.ts'
import { aEntrada, camposDelFormulario, controlDe, entradasDelFormulario, validar, valoresDeLaUrl, valoresIniciales } from './formulario.ts'

const entrada = (name: string, namedType: string, o: Partial<SchemaInputField> = {}): SchemaInputField => ({
  name, type: namedType, namedType, kind: 'SCALAR', required: false, isList: false, isRelation: false, enumValues: [], ...o,
})

const inputs = [
  entrada('id', 'ID'), entrada('clientMutationId', 'String'), entrada('nombre', 'String', { required: true }), entrada('descripcion', 'String'),
  entrada('asientos', 'Int'), entrada('activo', 'Boolean', { required: true }), entrada('salida', 'Time'), entrada('fechaAlta', 'Date'),
  entrada('empresa', 'Empresa', { kind: 'OBJECT', isRelation: true, required: true }), entrada('servicios', 'Servicio', { kind: 'OBJECT', isRelation: true, isList: true }),
  entrada('estado', 'EstadoBus', { kind: 'ENUM', enumValues: ['ACTIVO', 'EN_TALLER'] }), entrada('password', 'String'), entrada('correo', 'String'), entrada('color', 'Color'),
]
const bus = {
  name: 'Bus', fields: inputs.map((f) => ({ ...f, isSubcollection: f.name === 'ventas' })),
  create: { kind: 'create', field: 'createBus', inputType: 'createBusInput', payloadType: '', returnsField: 'bus', inputFields: inputs },
  update: { kind: 'update', field: 'updateBus', inputType: 'updateBusInput', payloadType: '', returnsField: 'bus', inputFields: inputs },
} as unknown as EntitySchema

describe('campos del formulario', () => {
  it('sin configuración, los de la entidad que la mutación acepta, sin id', () => {
    const campos = camposDelFormulario(bus, [], 'crear')
    expect(campos.map((c) => c.nombre)).toEqual(['nombre', 'descripcion', 'asientos', 'activo', 'salida', 'fechaAlta', 'empresa', 'servicios', 'estado', 'password', 'correo', 'color'])
    expect(campos.find((c) => c.nombre === 'activo')!.requerido).toBe(false)
  })
  it('con configuración, las visibles en su orden y con su etiqueta', () => {
    expect(entradasDelFormulario([{ field: 'empresa', position: 2 }, { field: 'nombre', position: 1, label: 'Nombre del bus' }, { field: 'asientos', visible: false }], bus)).toEqual([
      { nombre: 'nombre', etiqueta: 'Nombre del bus' },
      { nombre: 'empresa' },
    ])
  })
  it('elige el control de cada campo', () => {
    const c = Object.fromEntries(camposDelFormulario(bus, [], 'editar').map((x) => [x.nombre, x.control]))
    expect(c).toMatchObject({ nombre: 'texto', descripcion: 'area', asientos: 'entero', activo: 'booleano', salida: 'hora', fechaAlta: 'fecha', empresa: 'relacion', servicios: 'relacion', estado: 'opciones', password: 'clave', correo: 'correo', color: 'color' })
    expect(controlDe(entrada('icon', 'IconName'))).toBe('icono')
  })
  it('al editar, la contraseña no es obligatoria', () => {
    const inputsReq = { ...bus, update: { ...bus.update!, inputFields: inputs.map((f) => (f.name === 'password' ? { ...f, required: true } : f)) } }
    expect(camposDelFormulario(inputsReq, [], 'editar').find((c) => c.nombre === 'password')!.requerido).toBe(false)
  })
})

describe('valores', () => {
  const campos = camposDelFormulario(bus, [], 'editar')
  it('carga un registro en los controles', () => {
    const v = valoresIniciales(campos, {
      nombre: 'Bus 1', asientos: 40, activo: true, salida: '1970-01-01T06:30:00-06:00', fechaAlta: '2026-02-03T00:00:00-06:00',
      empresa: { id: '/api/empresas/1', label: 'FDN' }, servicios: [{ id: '/api/servicios/2' }], estado: 'ACTIVO', password: 'x',
    })
    expect(v).toMatchObject({ nombre: 'Bus 1', asientos: '40', activo: true, salida: '06:30', fechaAlta: '2026-02-03', empresa: '/api/empresas/1', servicios: ['/api/servicios/2'], estado: 'ACTIVO', password: '', descripcion: '' })
  })
  it('valida obligatorios, números y correos', () => {
    expect(validar(campos, { nombre: '', empresa: null, asientos: '4.5', correo: 'no' })).toEqual({
      nombre: 'Este campo es obligatorio.', empresa: 'Elige una opción.', asientos: 'Escribe un número entero.', correo: 'Escribe un correo válido.',
    })
  })
  it('arma la entrada de la mutación', () => {
    expect(aEntrada(campos, { nombre: ' Bus 1 ', asientos: '40', activo: false, empresa: '', servicios: ['/api/servicios/2'], password: '', descripcion: '', salida: '06:30:00', estado: '' }, 'editar')).toEqual({
      nombre: 'Bus 1', asientos: 40, activo: false, empresa: null, servicios: ['/api/servicios/2'], descripcion: null, salida: '06:30', estado: null,
    })
  })
  it('toma valores de un alta de la URL', () => {
    const q = new URLSearchParams('empresa=3&nombre=Nuevo&otra=1')
    expect(valoresDeLaUrl(campos, q, (d, id) => `/api/${d.toLowerCase()}s/${id}`)).toEqual({ empresa: '/api/empresas/3', nombre: 'Nuevo' })
  })
})
