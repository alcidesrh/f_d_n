import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import * as appApi from '@/core/agencia/appApi'
import * as api from '@/core/venta/api'
import type { SalidaResumen } from '@/core/venta/types'
import { useVentaAgenciaStore } from '../store'

vi.mock('@/core/venta/api', () => ({
  fetchContexto: vi.fn<() => Promise<unknown>>(async () => ({ canal: 'agencia', agencia: null })),
  fetchSalidas: vi.fn<() => Promise<unknown[]>>(async () => []),
  fetchSalida: vi.fn<(id: number) => Promise<unknown>>(async (id) => ({ id, trayectos: [{ id: 100 + id, origen: 1, destino: 2, completo: true, clases: ['A'] }], croquis: [] })),
  fetchOcupacion: vi.fn<() => Promise<unknown>>(async () => ({ asientos: [], recomendados: [] })),
  cotizar: vi.fn<(body: { asientos: number[] }) => Promise<unknown>>(async (b) => ({ asientos: [], total: { centavos: b.asientos.length * 10000, moneda: 'GTQ', texto: 'Q' } })),
  vender: vi.fn<(pedido: { salida: number }) => Promise<unknown>>(async (p) => ({ id: p.salida * 10 })),
  errorVenta: vi.fn<(e: unknown) => unknown>((e) => (e as { cuerpo?: unknown })?.cuerpo ?? null),
}))
vi.mock('@/core/agencia/appApi', () => ({
  fetchRutasAgencia: vi.fn<() => Promise<unknown>>(),
  elegirRutasAgencia: vi.fn<() => Promise<unknown>>(),
  enviarBoletoAgencia: vi.fn<(venta: number, correo: string, otras?: number[]) => Promise<unknown>>(async (_v, correo) => ({ correo })),
}))

const GUA = { id: 1, nombre: 'Guatemala', alias: 'GUA' }
const FLO = { id: 2, nombre: 'Flores', alias: 'FLO' }
const salida = (id: number, ida = true) =>
  ({ id, salida: '2026-12-20T10:00:00-06:00', estado: 'programada', ruta: { id: ida ? 10 : 11, nombre: '', origen: ida ? GUA : FLO, destino: ida ? FLO : GUA }, vendidos: 0, capacidad: 40, viaje: { trayecto: 100 + id } }) as unknown as SalidaResumen

const esperar = () => new Promise((r) => setTimeout(r, 0))

describe('venta de la app de agencias', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('ida y vuelta: dos ventas y un solo correo con las dos', async () => {
    const s = useVentaAgenciaStore()
    s.idaYVuelta = true
    await s.elegirSalida('ida', salida(1))
    s.alternarAsiento('ida', 5)
    s.alternarAsiento('ida', 6)
    await s.elegirSalida('regreso', salida(2, false))
    s.alternarAsiento('regreso', 7)
    s.alternarAsiento('regreso', 8)
    s.alternarAsiento('regreso', 9) // en el regreso, tantos como en la ida
    await esperar()
    expect(s.tramos.regreso?.seleccion).toEqual([7, 8])

    s.cliente = { id: 3 } as never
    s.correo = 'ana@correo.com'
    expect(s.listoParaVender).toBe(true)
    const r = await s.vender()

    expect(vi.mocked(api.vender).mock.calls.map(([p]) => [p.salida, p.trayecto, p.asientos])).toEqual([
      [1, 101, [{ asiento: 5 }, { asiento: 6 }]],
      [2, 102, [{ asiento: 7 }, { asiento: 8 }]],
    ])
    expect(appApi.enviarBoletoAgencia).toHaveBeenCalledExactlyOnceWith(10, 'ana@correo.com', [20])
    expect(r).toMatchObject({ correo: 'ana@correo.com', error: null })
    expect(r?.ventas.map((v) => v.id)).toEqual([10, 20])
  })

  it('si el regreso falla, la ida queda vendida y al reintentar no se repite', async () => {
    const s = useVentaAgenciaStore()
    s.idaYVuelta = true
    await s.elegirSalida('ida', salida(1))
    s.alternarAsiento('ida', 5)
    await s.elegirSalida('regreso', salida(2, false))
    s.alternarAsiento('regreso', 7)
    await esperar()
    s.cliente = { id: 3 } as never
    vi.mocked(api.vender).mockResolvedValueOnce({ id: 10 } as never).mockRejectedValueOnce({ cuerpo: { error: 'Asiento ocupado', codigo: 'otro' } })

    const r1 = await s.vender()
    expect(r1).toMatchObject({ error: 'Asiento ocupado' })
    expect(r1?.ventas.map((v) => v.id)).toEqual([10])
    expect(appApi.enviarBoletoAgencia).not.toHaveBeenCalled()

    const r2 = await s.vender()
    expect(api.vender).toHaveBeenCalledTimes(3)
    expect(vi.mocked(api.vender).mock.calls[2]![0].salida).toBe(2)
    expect(r2?.ventas.map((v) => v.id)).toEqual([10, 20])
  })

  it('sin ida y vuelta solo se vende la ida, sin correo si está vacío', async () => {
    const s = useVentaAgenciaStore()
    await s.elegirSalida('ida', salida(1))
    s.alternarAsiento('ida', 5)
    await esperar()
    s.cliente = { id: 3 } as never
    const r = await s.vender()
    expect(api.vender).toHaveBeenCalledOnce()
    expect(appApi.enviarBoletoAgencia).not.toHaveBeenCalled()
    expect(r).toMatchObject({ correo: null, error: null })
  })
})
