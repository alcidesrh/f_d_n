import { describe, it, expect } from 'vitest'
import type { FormKitSchemaNode } from '@formkit/core'
import {
  humanizeLabel,
  capitalizeLabel,
  inferInputType,
  isTransferListField,
  buildFieldOptions,
  validationFor,
  hydrateInitialValues,
  serializeSubmitValue,
  serializeEntityForm,
  type FormFieldSource,
} from '@/features/entity-crud/form/formSchema'
import type { AgnosticOption } from '@/core/graphql/types'

function field(
  overrides: Partial<FormFieldSource> & Pick<FormFieldSource, 'name' | 'namedType'>,
): FormFieldSource {
  return {
    kind: 'SCALAR',
    required: false,
    isList: false,
    isRelation: false,
    enumValues: [],
    ...overrides,
  }
}

/** Nodo de campo (sintaxis corta) con `name` dado, buscando en el árbol anidado. */
function findField(nodes: FormKitSchemaNode[], name: string): Record<string, unknown> {
  const stack: unknown[] = [...nodes]
  while (stack.length > 0) {
    const node = stack.pop()
    if (node && typeof node === 'object') {
      const record = node as Record<string, unknown>
      if (record.$formkit && record.name === name) return record
      const children = record.children
      if (Array.isArray(children)) stack.push(...children)
    }
  }
  throw new Error(`campo "${name}" no encontrado en el schema`)
}

function findWrapper(nodes: FormKitSchemaNode[], name: string): FormKitSchemaNode {
  const stack: FormKitSchemaNode[] = [...nodes]
  while (stack.length > 0) {
    const node = stack.pop()!
    if (node && typeof node === 'object' && '$el' in node) {
      const record = node as { $el: string; children?: FormKitSchemaNode[] }
      const child = (record.children ?? []).find((c) => {
        if (!c || typeof c !== 'object') return false
        const inner = c as Record<string, unknown>
        return inner.$formkit && inner.name === name
      })
      if (child) return node
      stack.push(...(record.children ?? []))
    }
  }
  throw new Error(`wrapper del campo "${name}" no encontrado`)
}

const fullList: AgnosticOption[] = [
  { id: '/api/rutas/1', label: 'Ruta 1' },
  { id: '/api/rutas/2', label: 'Ruta 2' },
]

describe('humanizeLabel', () => {
  it('separa camelCase, snake/kebab y capitaliza', () => {
    expect(humanizeLabel('createdAt')).toBe('Created At')
    expect(humanizeLabel('numero_boleto')).toBe('Numero Boleto')
    expect(humanizeLabel('_id')).toBe('Id')
    expect(humanizeLabel('nombre')).toBe('Nombre')
  })
})

describe('capitalizeLabel', () => {
  it('capitaliza la primera letra y respeta el resto', () => {
    expect(capitalizeLabel('localidad')).toBe('Localidad')
    expect(capitalizeLabel('Número de boleto')).toBe('Número de boleto')
    expect(capitalizeLabel('CUIT')).toBe('CUIT')
  })
})

describe('opciones fijas (fieldOptions)', () => {
  const capacidades = [
    { label: 'Logística · Atender informática', value: 'afectacion.informatica' },
    { label: 'Logística · Supervisar', value: 'afectacion.supervisar' },
  ]

  it('un texto con opciones fijas se elige con Select y un arreglo JSON con MultiSelect', () => {
    const fields = [
      field({ name: 'target', namedType: 'String', required: true }),
      field({ name: 'escalamiento', namedType: 'Iterable' }),
      field({ name: 'nombre', namedType: 'String' }),
    ]
    const nodes = serializeEntityForm('TipoAfectacion', fields, {
      fieldOptions: { target: capacidades, escalamiento: capacidades },
      values: { target: 'afectacion.informatica', escalamiento: ['afectacion.supervisar'] },
    })

    const target = findField(nodes, 'target')
    expect(target.$formkit).toBe('Select')
    expect(target.options).toEqual(capacidades)
    expect(target.value).toBe('afectacion.informatica')
    expect(target.validation).toBe('required')

    const escalamiento = findField(nodes, 'escalamiento')
    expect(escalamiento.$formkit).toBe('MultiSelect')
    expect(escalamiento.value).toEqual(['afectacion.supervisar'])

    expect(findField(nodes, 'nombre').$formkit).toBe('InputText')
  })

  it('guarda los códigos tal cual', () => {
    const fields = [field({ name: 'target', namedType: 'String' }), field({ name: 'escalamiento', namedType: 'Iterable' })]
    expect(serializeSubmitValue(fields, { target: 'afectacion.flota', escalamiento: ['afectacion.supervisar'] })).toEqual({
      target: 'afectacion.flota',
      escalamiento: ['afectacion.supervisar'],
    })
  })
})

describe('isTransferListField', () => {
  it('usa la lista de transferencia para los permisos y acciones del rol', () => {
    const permisos = field({ name: 'permisos', namedType: 'Permiso', isRelation: true, isList: true })
    const acciones = field({ name: 'actions', namedType: 'Action', isRelation: true, isList: true })

    expect(isTransferListField('Role', permisos)).toBe(true)
    expect(isTransferListField('Role', acciones)).toBe(true)
  })

  it('deja el MultiSelect en otras entidades y en relaciones que no son listas', () => {
    const permisos = field({ name: 'permisos', namedType: 'Permiso', isRelation: true, isList: true })
    const rol = field({ name: 'rol', namedType: 'Role', isRelation: true })

    expect(isTransferListField('Usuario', permisos)).toBe(false)
    expect(isTransferListField('Role', rol)).toBe(false)
  })
})

describe('inferInputType', () => {
  it('mapea cada tipo de campo al Custom Input registrado', () => {
    expect(inferInputType(field({ name: 'nombre', namedType: 'String' }))).toBe('InputText')
    expect(inferInputType(field({ name: 'total', namedType: 'Float' }))).toBe('InputNumber')
    expect(inferInputType(field({ name: 'activo', namedType: 'Boolean' }))).toBe('ToggleSwitch')
    expect(inferInputType(field({ name: 'creado', namedType: 'DateTime' }))).toBe('DatePicker')
    expect(inferInputType(field({ name: 'password', namedType: 'String' }))).toBe('Password')
    expect(inferInputType(field({ name: 'descripcion', namedType: 'String' }))).toBe('TextArea')
    expect(
      inferInputType(
        field({ name: 'estado', namedType: 'Estado', kind: 'ENUM', enumValues: ['A'] }),
      ),
    ).toBe('Select')
    expect(
      inferInputType(field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true })),
    ).toBe('Select')
    expect(
      inferInputType(field({ name: 'icon', namedType: 'Icon', kind: 'OBJECT', isRelation: true })),
    ).toBe('IconPicker')
    expect(
      inferInputType(
        field({ name: 'icons', namedType: 'Icon', kind: 'OBJECT', isRelation: true, isList: true }),
      ),
    ).toBe('MultiSelect')
    expect(
      inferInputType(
        field({
          name: 'boletas',
          namedType: 'Boleta',
          kind: 'OBJECT',
          isRelation: true,
          isList: true,
        }),
      ),
    ).toBe('MultiSelect')
  })
})

describe('validationFor', () => {
  it('aplica required por nulabilidad y reglas por tipo/nombre', () => {
    expect(validationFor(field({ name: 'nombre', namedType: 'String', required: true }))).toBe(
      'required',
    )
    expect(validationFor(field({ name: 'total', namedType: 'Float' }))).toBe('number')
    expect(validationFor(field({ name: 'total', namedType: 'Float', required: true }))).toBe(
      'required|number',
    )
    expect(validationFor(field({ name: 'correo', namedType: 'String' }))).toBe('email')
    expect(validationFor(field({ name: 'sitioWeb', namedType: 'String' }))).toBe('url')
    expect(validationFor(field({ name: 'nombre', namedType: 'String' }))).toBeUndefined()
  })
})

describe('buildFieldOptions', () => {
  it('mapea fullList de relaciones a { label, value: IRI }', () => {
    const entry = field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true })
    expect(buildFieldOptions(entry, fullList)).toEqual([
      { label: 'Ruta 1', value: '/api/rutas/1' },
      { label: 'Ruta 2', value: '/api/rutas/2' },
    ])
  })

  it('soporta la forma real del backend `{ value: IRI, label }` (regresión)', () => {
    const entry = field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true })
    expect(
      buildFieldOptions(entry, [
        { value: '/api/rutas/1', label: 'Ruta 1' },
        { value: '/api/rutas/2', label: 'Ruta 2' },
      ]),
    ).toEqual([
      { label: 'Ruta 1', value: '/api/rutas/1' },
      { label: 'Ruta 2', value: '/api/rutas/2' },
    ])
  })

  it('usa enumValues como opciones de enums', () => {
    const entry = field({
      name: 'estado',
      namedType: 'Estado',
      kind: 'ENUM',
      enumValues: ['ACTIVO', 'VENDIDO'],
    })
    expect(buildFieldOptions(entry, [])).toEqual([
      { label: 'ACTIVO', value: 'ACTIVO' },
      { label: 'VENDIDO', value: 'VENDIDO' },
    ])
  })
})

describe('serializeEntityForm', () => {
  const fields = [
    field({ name: 'numero', namedType: 'String', required: true }),
    field({ name: 'total', namedType: 'Float' }),
    field({ name: 'activo', namedType: 'Boolean' }),
    field({ name: 'fecha', namedType: 'Date' }),
    field({ name: 'password', namedType: 'String' }),
    field({ name: 'descripcion', namedType: 'String' }),
    field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true }),
    field({ name: 'boletas', namedType: 'Boleta', kind: 'OBJECT', isRelation: true, isList: true }),
    field({ name: 'estado', namedType: 'Estado', kind: 'ENUM', enumValues: ['A', 'B'] }),
  ]

  it('usa sintaxis corta $formkit con props planas y labels humanizados', () => {
    const schema = serializeEntityForm('Boleto', [field({ name: 'numero', namedType: 'String' })])
    expect(schema).toHaveLength(1)
    const node = findField(schema, 'numero')
    expect(node.$formkit).toBe('InputText')
    expect(node.name).toBe('numero')
    expect(node.label).toBe('Numero')
    expect(node.key).toContain('Boleto.numero')
  })

  it('aplica validaciones y valores iniciales hidratados', () => {
    const schema = serializeEntityForm(
      'Boleto',
      [field({ name: 'total', namedType: 'Float', required: true })],
      { values: { total: 42 } },
    )
    const node = findField(schema, 'total')
    expect(node.validation).toBe('required|number')
    expect(node.value).toBe(42)
  })

  it('configura InputNumber entero y DatePicker', () => {
    const schema = serializeEntityForm('Boleto', [
      field({ name: 'cantidad', namedType: 'Int' }),
      field({ name: 'fecha', namedType: 'Date' }),
    ])
    expect(findField(schema, 'cantidad')).toMatchObject({
      $formkit: 'InputNumber',
      minFractionDigits: 0,
      maxFractionDigits: 0,
    })
    expect(findField(schema, 'fecha')).toMatchObject({
      $formkit: 'DatePicker',
      dateFormat: 'dd/mm/yy',
      showIcon: true,
    })
  })

  it('serializa relaciones únicas como Select con filter y opciones', () => {
    const schema = serializeEntityForm(
      'Boleto',
      [field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true })],
      { relationOptions: { ruta: fullList } },
    )
    expect(findField(schema, 'ruta')).toMatchObject({
      $formkit: 'Select',
      filter: true,
      showClear: true,
      options: [
        { label: 'Ruta 1', value: '/api/rutas/1' },
        { label: 'Ruta 2', value: '/api/rutas/2' },
      ],
    })
  })

  it('serializa relaciones múltiples como MultiSelect con filter', () => {
    const schema = serializeEntityForm(
      'Boleto',
      [
        field({
          name: 'boletas',
          namedType: 'Boleta',
          kind: 'OBJECT',
          isRelation: true,
          isList: true,
        }),
      ],
      { relationOptions: { boletas: fullList } },
    )
    expect(findField(schema, 'boletas')).toMatchObject({
      $formkit: 'MultiSelect',
      filter: true,
      display: 'chip',
      options: [
        { label: 'Ruta 1', value: '/api/rutas/1' },
        { label: 'Ruta 2', value: '/api/rutas/2' },
      ],
    })
  })

  it('serializa enums como Select con sus valores', () => {
    const schema = serializeEntityForm('Boleto', [
      field({ name: 'estado', namedType: 'Estado', kind: 'ENUM', enumValues: ['A', 'B'] }),
    ])
    expect(findField(schema, 'estado')).toMatchObject({
      $formkit: 'Select',
      filter: true,
      options: [
        { label: 'A', value: 'A' },
        { label: 'B', value: 'B' },
      ],
    })
  })

  it('muestra id deshabilitado en update y habilitado en create', () => {
    const id = field({ name: 'id', namedType: 'ID' })
    const updateSchema = serializeEntityForm('Boleto', [id], { mode: 'update' })
    expect(findField(updateSchema, 'id').disabled).toBe(true)
    const createSchema = serializeEntityForm('Boleto', [id], { mode: 'create' })
    expect(findField(createSchema, 'id').disabled).toBeUndefined()
  })

  it('respeta labels por campo', () => {
    const schema = serializeEntityForm('Boleto', [field({ name: 'numero', namedType: 'String' })], {
      labels: { numero: 'Número de boleto' },
    })
    expect(findField(schema, 'numero').label).toBe('Número de boleto')
  })

  it('capitaliza labels configurados en minúscula', () => {
    const schema = serializeEntityForm('Boleto', [field({ name: 'numero', namedType: 'String' })], {
      labels: { numero: 'numero boleto' },
    })
    expect(findField(schema, 'numero').label).toBe('Numero boleto')
  })

  it('capitaliza labels de opciones de enums (el valor se envía intacto)', () => {
    const schema = serializeEntityForm('Boleto', [
      field({
        name: 'estado',
        namedType: 'Estado',
        kind: 'ENUM',
        enumValues: ['activo', 'vendido'],
      }),
    ])
    expect(findField(schema, 'estado').options).toEqual([
      { label: 'Activo', value: 'activo' },
      { label: 'Vendido', value: 'vendido' },
    ])
  })

  it('envuelve en grid responsive y TextArea a ancho completo', () => {
    const schema = serializeEntityForm('Boleto', [
      field({ name: 'nombre', namedType: 'String' }),
      field({ name: 'descripcion', namedType: 'String' }),
    ])
    const rows = schema.filter((node): node is FormKitSchemaNode =>
      Boolean(node && typeof node === 'object' && (node as { $el?: string }).$el === 'div'),
    )
    expect(rows.length).toBeGreaterThan(0)
    const first = rows[0] as { attrs?: { class?: string } }
    expect(first.attrs?.class).toContain('grid grid-cols-1 @xl:grid-cols-2')
    const wrapper = findWrapper(schema, 'descripcion') as { attrs?: { class?: string } }
    expect(wrapper.attrs?.class).toContain('@xl:col-span-2')
  })

  it('produce JSON plano (round-trip estable)', () => {
    const schema = serializeEntityForm('Boleto', fields, {
      relationOptions: { ruta: fullList, boletas: fullList },
    })
    expect(JSON.parse(JSON.stringify(schema))).toEqual(schema)
  })
})

describe('hydrateInitialValues', () => {
  const fields = [
    field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true }),
    field({ name: 'boletas', namedType: 'Boleta', kind: 'OBJECT', isRelation: true, isList: true }),
    field({ name: 'fecha', namedType: 'Date' }),
  ]

  it('reduce relaciones { id, label } a IRIs (lista y única)', () => {
    const values = hydrateInitialValues(fields, {
      ruta: { id: '/api/rutas/1', label: 'Ruta 1' },
      boletas: [{ id: '/api/boletas/1' }, { id: '/api/boletas/2' }, null],
    })
    expect(values.ruta).toBe('/api/rutas/1')
    expect(values.boletas).toEqual(['/api/boletas/1', '/api/boletas/2'])
  })

  it('convierte fechas ISO a Date local y descarta clientMutationId/id en create', () => {
    const values = hydrateInitialValues(
      [...fields, field({ name: 'id', namedType: 'ID' })],
      { fecha: '2024-01-15T10:00:00Z', clientMutationId: 'x', id: '/api/boletos/9' },
      'create',
    )
    expect(values.fecha).toBeInstanceOf(Date)
    expect((values.fecha as Date).getFullYear()).toBe(2024)
    expect(values.clientMutationId).toBeUndefined()
    expect(values.id).toBeUndefined()
  })

  it('devuelve {} sin item', () => {
    expect(hydrateInitialValues(fields, null)).toEqual({})
  })
})

describe('serializeSubmitValue', () => {
  const fields = [
    field({ name: 'fecha', namedType: 'Date' }),
    field({ name: 'total', namedType: 'Float' }),
    field({ name: 'ruta', namedType: 'Ruta', kind: 'OBJECT', isRelation: true }),
    field({ name: 'boletas', namedType: 'Boleta', kind: 'OBJECT', isRelation: true, isList: true }),
  ]

  it('normaliza fechas Date e ISO a YYYY-MM-DD local y pasa el resto', () => {
    const local = new Date(2024, 0, 15, 12, 0, 0)
    const out = serializeSubmitValue(fields, {
      fecha: local,
      total: 12.5,
    })
    expect(out.fecha).toBe('2024-01-15')
    expect(out.total).toBe(12.5)
  })

  it('recorta strings ISO y pasa nulls', () => {
    const out = serializeSubmitValue(fields, { fecha: '2024-02-20T23:59:59Z', total: null })
    expect(out.fecha).toBe('2024-02-20')
    expect(out.total).toBeNull()
  })

  it('manda null, no cadena vacía, para una fecha u hora vacía (regresión: BoletoTarifa)', () => {
    const out = serializeSubmitValue(fields, { fecha: '' })
    expect(out.fecha).toBeNull()
  })

  it('reduce relaciones a IRIs escalares sin importar la forma del valor (regresión)', () => {
    const local = new Date(2024, 0, 15, 12, 0, 0)
    const out = serializeSubmitValue(fields, {
      fecha: local,
      ruta: { label: 'Ruta 1', value: '/api/rutas/1' },
      boletas: ['/api/boletas/1', { id: '/api/boletas/2' }, { value: '/api/boletas/3' }, null],
    })
    expect(out.ruta).toBe('/api/rutas/1')
    expect(out.boletas).toEqual(['/api/boletas/1', '/api/boletas/2', '/api/boletas/3'])
    expect(out.fecha).toBe('2024-01-15')
  })

  it('solo envía los campos del formulario visible, no todo lo que venga en los datos', () => {
    const out = serializeSubmitValue(fields, { fecha: '2024-02-20', total: 3, oculto: 'x', id: '/api/x/1' })
    expect(out).toEqual({ fecha: '2024-02-20', total: 3 })
  })

  it('omite un campo visible que no está en los datos', () => {
    const out = serializeSubmitValue(fields, { total: 3 })
    expect(out).toEqual({ total: 3 })
  })
})

describe('íconos (escalar IconName: Enclave.icon)', () => {
  const icon = field({ name: 'icon', namedType: 'IconName' })

  it('se elige con el buscador de íconos, como una relación con Icon', () => {
    expect(inferInputType(icon)).toBe('IconPicker')
    const schema = serializeEntityForm('Enclave', [icon], { values: { icon: 'storefront-outline' } })
    expect(findField(schema, 'icon')).toMatchObject({ $formkit: 'IconPicker', value: 'storefront-outline' })
  })

  it('hidrata y manda el nombre tal cual (no es un IRI que resolver)', () => {
    expect(hydrateInitialValues([icon], { icon: 'storefront-outline' }, 'update')).toEqual({ icon: 'storefront-outline' })
    expect(serializeSubmitValue([icon], { icon: 'garage-door-open' })).toEqual({ icon: 'garage-door-open' })
    expect(serializeSubmitValue([icon], { icon: null })).toEqual({ icon: null })
  })
})

describe('colores (escalar Color: Empresa.color)', () => {
  const color = field({ name: 'color', namedType: 'Color' })

  it('se elige con el selector de colores, no como texto ni Select', () => {
    expect(inferInputType(color)).toBe('ColorPicker')
    const schema = serializeEntityForm('Empresa', [color], { values: { color: 'emerald' } })
    expect(findField(schema, 'color')).toMatchObject({ $formkit: 'ColorPicker', value: 'emerald' })
    expect(findField(schema, 'color')).not.toHaveProperty('options')
  })

  it('hidrata y manda la rampa tal cual', () => {
    expect(hydrateInitialValues([color], { color: 'orange' }, 'update')).toEqual({ color: 'orange' })
    expect(serializeSubmitValue([color], { color: 'teal' })).toEqual({ color: 'teal' })
    expect(serializeSubmitValue([color], { color: null })).toEqual({ color: null })
  })
})

describe('horas (escalar Time, regresión: BoletoTarifa)', () => {
  const horaDesde = field({ name: 'horaDesde', namedType: 'Time' })

  it('pinta un input de hora, no un DatePicker', () => {
    expect(inferInputType(horaDesde)).toBe('InputTime')
    const schema = serializeEntityForm('BoletoTarifa', [horaDesde], { values: { horaDesde: '22:15' } })
    expect(findField(schema, 'horaDesde')).toMatchObject({ $formkit: 'InputTime', value: '22:15' })
    expect(findField(schema, 'horaDesde')).not.toHaveProperty('dateFormat')
  })

  it('hidrata la hora tal cual llega (HH:mm), sin volverla un Date', () => {
    const values = hydrateInitialValues([horaDesde], { horaDesde: '14:00' }, 'update')
    expect(values.horaDesde).toBe('14:00')
  })

  it('manda HH:mm: sin segundos, sin recortarla como fecha y null si está vacía', () => {
    expect(serializeSubmitValue([horaDesde], { horaDesde: '14:00' })).toEqual({ horaDesde: '14:00' })
    expect(serializeSubmitValue([horaDesde], { horaDesde: '14:00:30' })).toEqual({ horaDesde: '14:00' })
    expect(serializeSubmitValue([horaDesde], { horaDesde: '' })).toEqual({ horaDesde: null })
    expect(serializeSubmitValue([horaDesde], { horaDesde: null })).toEqual({ horaDesde: null })
    expect(serializeSubmitValue([horaDesde], { horaDesde: new Date(2026, 10, 29, 7, 5) })).toEqual({ horaDesde: '07:05' })
  })
})
