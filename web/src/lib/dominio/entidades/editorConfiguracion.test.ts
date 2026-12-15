import { describe, expect, it } from 'vitest'
import { anchoValido, cambiarVisible, columnaPayload, huellaListado, leerAtributos, leerTamanos, mover, opcionesPayload, ordenar, rolesOcupados, type ColumnaDto, type ConfigListadoDto } from './editorConfiguracion.ts'

const col = (id: number, visible = true, extra: Partial<ColumnaDto> = {}): ColumnaDto => ({ id, field: `f${id}`, label: null, position: id, visible, kind: null, attrs: null, sortable: null, filterable: null, autocomplete: null, editable: null, width: null, ...extra })

describe('editor de configuración de entidades', () => {
  it('acepta presets, longitudes y fracciones, y no porcentajes', () => {
    for (const v of ['', 'md', '12rem', '160px', '2fr', ' 1.5fr ', null]) expect(anchoValido(v)).toBe(true)
    for (const v of ['50%', 'ancho', '12', 'xxl']) expect(anchoValido(v)).toBe(false)
  })

  it('ordena por posición sin tocar el original', () => {
    const a = [col(3), col(1), col(2)]
    expect(ordenar(a).map((c) => c.id)).toEqual([1, 2, 3])
    expect(a[0]!.id).toBe(3)
  })

  it('al ocultar baja al final, al mostrar va tras las visibles', () => {
    const filas = [col(1), col(2), col(3), col(4, false)]
    expect(cambiarVisible(filas, 0, false).map((c) => [c.id, c.visible])).toEqual([[2, true], [3, true], [4, false], [1, false]])
    expect(cambiarVisible(filas, 3, true).map((c) => c.id)).toEqual([1, 2, 3, 4])
    const ocultas = [col(1), col(2, false), col(3, false)]
    expect(cambiarVisible(ocultas, 2, true).map((c) => c.id)).toEqual([1, 3, 2])
  })

  it('mueve una fila y no hace nada fuera de rango', () => {
    expect(mover([1, 2, 3], 0, 2)).toEqual([2, 3, 1])
    expect(mover([1, 2, 3], 2, 0)).toEqual([3, 1, 2])
    expect(mover([1, 2, 3], 0, 5)).toEqual([1, 2, 3])
  })

  it('el payload toma la posición del índice y apaga lo nulo', () => {
    expect(columnaPayload(col(7, true, { width: ' md ', label: '' }), 0)).toMatchObject({ position: 1, sortable: false, width: 'md', label: null })
  })

  it('las opciones vacías no se guardan', () => {
    expect(opcionesPayload({ pageSize: undefined, pageSizes: [], filterMode: 'and' })).toEqual({ filterMode: 'and' })
    expect(opcionesPayload({})).toBeNull()
  })

  it('la huella ve reordenar y no ve null contra false', () => {
    const a = [col(1), col(2)]
    expect(huellaListado(a, {})).not.toBe(huellaListado([a[1]!, a[0]!], {}))
    expect(huellaListado([col(1, true, { sortable: null })], {})).toBe(huellaListado([col(1, true, { sortable: false })], {}))
  })

  it('lee los tamaños de página', () => {
    expect(leerTamanos('50, 10;25 10')).toEqual([10, 25, 50])
    expect(leerTamanos('  ')).toBeUndefined()
    expect(leerTamanos('10, 0')).toBeNull()
    expect(leerTamanos('10, 600')).toBeNull()
  })

  it('attrs es un objeto JSON o nada', () => {
    expect(leerAtributos('{"class":"x"}')).toEqual({ class: 'x' })
    expect(leerAtributos('')).toBeNull()
    expect(leerAtributos('[1]')).toBeUndefined()
    expect(leerAtributos('{x')).toBeUndefined()
  })

  it('un rol está en una sola configuración', () => {
    const c = (id: number, roles: number[]): ConfigListadoDto => ({ id, nombre: `C${id}`, position: id, porDefecto: !roles.length, roles, listOptions: null, collectionFieldConfig: [] })
    const m = rolesOcupados([c(1, []), c(2, [5, 6]), c(3, [7])], 2)
    expect([...m]).toEqual([[7, 'C3']])
  })
})
