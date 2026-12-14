import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import PrimeVue from 'primevue/config'
import SalidasLista from '@/features/venta/SalidasLista.vue'
import type { SalidaResumen } from '@/core/venta/types'

// jsdom no trae matchMedia (la lista lo usa para la densidad de las filas).
vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }))

const salida = (id: number, extra: Partial<SalidaResumen> = {}): SalidaResumen => ({
  id,
  salida: '2026-10-10T08:00:00-06:00',
  salidaEstacion: null,
  estado: 'programada',
  empresa: { id: 1, nombre: 'Fuente del Norte' },
  bus: { id: 7, codigo: 'B-07', gama: 'Oro', claseId: null },
  ruta: { id: 3, nombre: 'Guatemala - Flores', origen: { id: 1, nombre: 'Guatemala', alias: 'GUA' }, destino: { id: 2, nombre: 'Flores', alias: 'FLO' } },
  vendidos: 12,
  capacidad: 40,
  precios: [
    { clase: 'A', precio: { centavos: 10000, moneda: 'GTQ', texto: 'Q 100.00' } },
    { clase: 'B', precio: { centavos: 12550, moneda: 'GTQ', texto: 'Q 125.50' } },
  ],
  ...extra,
})

const montar = (salidas: SalidaResumen[], salidaId: number | null = null, extra: Record<string, unknown> = {}) =>
  mount(SalidasLista, { props: { salidas, cargando: false, salidaId, ...extra }, global: { plugins: [PrimeVue] }, attachTo: document.body })

/** Bus de dos plantas: 10 A abajo, 30 B arriba (con 2 y 10 vendidos). */
const plazas: SalidaResumen['plazas'] = [
  { clase: 'A', planta: 1, capacidad: 10, vendidos: 2 },
  { clase: 'B', planta: 2, capacidad: 30, vendidos: 10 },
]

/** Las tarjetas (el móvil): la lista con un ancho de contenedor por debajo de `cardsBelow`. */
function montarTarjetas(salidas: SalidaResumen[], extra: Record<string, unknown> = {}) {
  const ancho = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({ width: 360 } as DOMRect)
  const w = montar(salidas, null, extra)
  ancho.mockRestore()
  return w
}

describe('SalidasLista', () => {
  it('pinta una fila por salida con ruta, bus, precios y libres', () => {
    const w = montar([salida(1), salida(2, { bus: null, vendidos: null })])
    const filas = w.findAll('.dg-brow')
    expect(filas).toHaveLength(2)
    expect(filas[0]!.findAll('.ruta .truncate').map((l) => l.text())).toEqual(['Guatemala → Flores'])
    expect(filas[0]!.find('.precios').text()).toBe('A Q 100B Q 125.50')
    expect(filas[0]!.find('.asientos__total').exists()).toBe(false)
    expect(filas[0]!.text()).toContain('B-07')
    // Sin `plazas` no se sabe cuántos libres hay por clase.
    expect(filas[0]!.find('.libres-clase').text()).toBe('——')
    w.unmount()
  })

  it('muestra la hora de salida, la ruta del bus sin horas y sube en / baja en con su hora', () => {
    const w = montar([
      salida(1, {
        salida: '2026-10-10T23:30:00-06:00',
        viaje: {
          sube: { id: 76, nombre: 'Coatepeque', hora: '2026-10-11T00:50:00-06:00', aprox: true },
          baja: { id: 74, nombre: 'Aguilar Batres', hora: '2026-10-11T05:20:00-06:00', aprox: true },
          intermedias: 7,
          inicio: { id: 1, nombre: 'Guatemala', hora: '2026-10-10T23:30:00-06:00', aprox: false },
          fin: { id: 2, nombre: 'Flores', hora: '2026-10-11T08:00:00-06:00', aprox: true },
          trayecto: null,
        },
      }),
    ])
    const fila = w.find('.dg-brow')
    const celdas = fila.findAll('.celda')
    // Hora, ruta, sube en, baja en.
    expect(celdas[0]!.text()).toContain('11:30')
    expect(celdas[2]!.text()).toContain('Coatepeque')
    expect(celdas[2]!.text()).toContain('≈ 12:50')
    expect(celdas[3]!.text()).toContain('Aguilar Batres')
    expect(celdas[3]!.text()).toContain('≈ 05:20')
    expect(celdas[3]!.text()).not.toContain('+1')
    expect(fila.findAll('.ruta .truncate').map((l) => l.text())).toEqual(['Guatemala → Flores'])
    expect(fila.text()).not.toContain('llega')
    w.unmount()
  })

  it('sin tarifa lo dice en el precio y no deja elegir la salida', async () => {
    const w = montar([salida(1, { precios: [] }), salida(2)])
    const [sinTarifa, conTarifa] = w.findAll('.dg-brow')
    expect(sinTarifa!.classes()).toContain('is-sin-tarifa')
    expect(sinTarifa!.text()).toContain('Sin tarifa')
    expect(conTarifa!.classes()).not.toContain('is-sin-tarifa')
    await sinTarifa!.trigger('click')
    await conTarifa!.trigger('click')
    expect(w.emitted('elegir')).toEqual([[2]])
    w.unmount()
  })

  it('emite elegir con clic y con Enter, y resalta la elegida', async () => {
    const w = montar([salida(1), salida(2)], 2)
    const filas = w.findAll('.dg-brow')
    expect(filas[1]!.classes()).toContain('is-selected')
    expect(filas[0]!.classes()).not.toContain('is-selected')
    await filas[0]!.trigger('click')
    await filas[1]!.trigger('keydown', { key: 'Enter' })
    expect(w.emitted('elegir')).toEqual([[1], [2]])
    w.unmount()
  })

  it('marca las canceladas y las que no se venden', () => {
    const w = montar([salida(1, { estado: 'cancelada' }), salida(2, { bus: null }), salida(3)])
    const [cancelada, sinBus, normal] = w.findAll('.dg-brow')
    expect(cancelada!.classes()).toEqual(expect.arrayContaining(['is-cancelada', 'is-no-vendible']))
    expect(sinBus!.classes()).toContain('is-no-vendible')
    expect(normal!.classes()).not.toContain('is-no-vendible')
    w.unmount()
  })

  it('en la tabla, junto al precio de cada clase, sus libres (sin vendidos ni plantas)', () => {
    const w = montar([salida(1, { plazas, vendidos: 12 })])
    const fila = w.find('.dg-brow')
    expect(fila.find('.libres-clase').findAll('span').map((l) => l.text())).toEqual(['8', '20'])
    expect(fila.find('.asientos__vendidos').exists()).toBe(false)
    expect(fila.text()).not.toContain('PB')
    w.unmount()
  })

  const viaje: SalidaResumen['viaje'] = {
    sube: { id: 76, nombre: 'Coatepeque', hora: '2026-10-10T09:50:00-06:00', aprox: true },
    baja: { id: 74, nombre: 'Flores', hora: '2026-10-10T18:20:00-06:00', aprox: true },
    intermedias: 3,
    inicio: { id: 1, nombre: 'Guatemala', hora: '2026-10-10T08:00:00-06:00', aprox: false },
    fin: { id: 2, nombre: 'Flores', hora: '2026-10-10T18:20:00-06:00', aprox: true },
    trayecto: null,
  }

  it('en móvil, con bus de dos plantas, la clase A va arriba y la B junto al viaje; sin siglas; con el menú de acciones', async () => {
    const w = montarTarjetas([salida(1, { plazas, viaje })], { conAcciones: true })
    await w.vm.$nextTick()
    const tarjeta = w.find('.tarjeta')
    const [linea1, linea2] = tarjeta.findAll('.tarjeta__linea')
    expect(linea1!.find('.tarjeta__hora').text()).toContain('09:50')
    expect(linea1!.find('.tarjeta__empresa').text()).toBe('Fuente Del Norte')
    expect(linea1!.findAll('.clase').map((c) => c.attributes('aria-label'))).toEqual(['Clase A: 8 libres, Q 100'])
    expect(linea2!.find('.tarjeta__viaje').text()).toBe('Coatepeque → Flores')
    expect(linea2!.findAll('.clase').map((c) => c.attributes('aria-label'))).toEqual(['Clase B: 20 libres, Q 125.50'])
    expect(tarjeta.text()).not.toContain('GUA')
    await tarjeta.find('.tarjeta__acciones button').trigger('click')
    expect(w.emitted('acciones')?.[0]?.[1]).toMatchObject({ id: 1 })
    expect(w.emitted('elegir')).toBeUndefined()
    w.unmount()
  })

  it('en móvil, con bus de una planta, las dos clases van arriba', async () => {
    const unaPlanta = plazas!.map((p) => ({ ...p, planta: 1 }))
    const w = montarTarjetas([salida(1, { plazas: unaPlanta, viaje })])
    await w.vm.$nextTick()
    const [linea1, linea2] = w.find('.tarjeta').findAll('.tarjeta__linea')
    expect(linea1!.findAll('.clase')).toHaveLength(2)
    expect(linea2!.find('.clase').exists()).toBe(false)
    w.unmount()
  })

  it('en móvil sin permiso de gestión no hay segunda columna', async () => {
    const w = montarTarjetas([salida(1)])
    await w.vm.$nextTick()
    expect(w.find('.tarjeta').exists()).toBe(true)
    expect(w.find('.tarjeta__acciones').exists()).toBe(false)
    w.unmount()
  })

  it('sin salidas muestra el aviso', () => {
    const w = montar([])
    expect(w.text()).toContain('No hay salidas para esa fecha y estación.')
    w.unmount()
  })
})
