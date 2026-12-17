import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { VistaPrevia } from './vista.svelte.ts'

describe('vista previa de un reporte', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('espera antes de consultar y se queda con la última query', async () => {
    const cargar = vi.fn(async (q: string) => q.toUpperCase())
    const v = new VistaPrevia(cargar, 100)
    v.consultar('a=1')
    v.consultar('a=2')
    expect(v.cargando).toBe(true)
    await vi.advanceTimersByTimeAsync(100)
    expect(cargar).toHaveBeenCalledTimes(1)
    expect(v.datos).toBe('A=2')
    expect(v.cargando).toBe(false)
  })

  it('no repite la misma query y se vacía sin query', async () => {
    const cargar = vi.fn(async () => 1)
    const v = new VistaPrevia(cargar, 10)
    v.consultar('x')
    await vi.advanceTimersByTimeAsync(10)
    v.consultar('x')
    await vi.advanceTimersByTimeAsync(10)
    expect(cargar).toHaveBeenCalledTimes(1)
    v.consultar(null)
    expect(v.datos).toBeNull()
  })

  it('guarda el error y deja reintentar', async () => {
    const cargar = vi.fn().mockRejectedValueOnce(new Error('Sin conexión con el servidor.')).mockResolvedValueOnce(5)
    const v = new VistaPrevia<number>(cargar, 10)
    v.consultar('x')
    await vi.advanceTimersByTimeAsync(10)
    expect(v.error).toBe('Sin conexión con el servidor.')
    v.reintentar()
    await vi.advanceTimersByTimeAsync(10)
    expect(v.datos).toBe(5)
    expect(v.error).toBeNull()
  })
})
