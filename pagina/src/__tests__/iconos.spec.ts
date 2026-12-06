import { describe, expect, it, vi } from 'vitest'
import grupos from 'virtual:iconos'
import { GRUPOS_ICONOS, cargadorIconos, grupoIcono, nombreIcono, type GrupoIconos } from '@/iconos'

describe('nombreIcono', () => {
  it('se queda con la familia Outlined, como el <icon> del frontend', () => {
    expect(nombreIcono('storefront-outline')).toBe('storefront-outline')
    expect(nombreIcono('storefront-rounded')).toBe('storefront')
    expect(nombreIcono('storefront-outline-sharp')).toBe('storefront-outline')
    expect(nombreIcono(' home ')).toBe('home')
  })
})

describe('grupoIcono', () => {
  it('reparte en GRUPOS_ICONOS y deja el relleno y el contorno juntos', () => {
    for (const nombre of ['home', 'garage-door-open', '123', 'directions-bus'])
      expect(grupoIcono(nombre)).toBe(grupoIcono(`${nombre}-outline`))
    const usados = new Set(['home', 'store', 'garage', 'flight', 'train', 'map'].map(grupoIcono))
    expect(usados.size).toBeGreaterThan(1)
    expect([...usados].every((k) => Number.isInteger(k) && k >= 0 && k < GRUPOS_ICONOS)).toBe(true)
  })
})

describe('cargadorIconos', () => {
  /** Un grupo falso por índice, que cuenta cuántas veces se pide. */
  function falsos(contenido: GrupoIconos) {
    const pedir = vi.fn(async () => ({ default: contenido }))
    return { pedir, grupos: Array.from({ length: GRUPOS_ICONOS }, () => pedir) }
  }

  it('pide cada grupo una sola vez', async () => {
    const { pedir, grupos } = falsos({ home: '<path d="h"/>', 'home-outline': '<path d="o"/>' })
    const cargar = cargadorIconos(grupos)
    expect(await cargar('home')).toBe('<path d="h"/>')
    expect(await cargar('home-outline')).toBe('<path d="o"/>')
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it('un contorno que no viene aparte es el relleno; lo que no existe, nulo', async () => {
    const cargar = cargadorIconos(falsos({ '123': '<path d="n"/>' }).grupos)
    expect(await cargar('123-outline')).toBe('<path d="n"/>')
    expect(await cargar('no-existe')).toBeNull()
  })

  it('si el grupo no llega, lo vuelve a pedir la próxima vez', async () => {
    const pedir = vi.fn().mockRejectedValueOnce(new Error('sin red')).mockResolvedValue({ default: { home: '<path/>' } })
    const cargar = cargadorIconos(Array.from({ length: GRUPOS_ICONOS }, () => pedir))
    await expect(cargar('home')).rejects.toThrow('sin red')
    expect(await cargar('home')).toBe('<path/>')
  })
})

describe('virtual:iconos (plugin iconosEnGrupos)', () => {
  const cargar = cargadorIconos(grupos)

  it('trae un ícono de Material Symbols y su contorno', async () => {
    expect(grupos).toHaveLength(GRUPOS_ICONOS)
    expect(await cargar('garage-door-open')).toMatch(/^<path /)
    expect(await cargar('garage-door-open-outline')).toMatch(/^<path /)
  })

  it('resuelve los nombres viejos (alias) y deja fuera las otras familias', async () => {
    const grupo = (await grupos[grupoIcono('storefront')]!()).default
    expect(Object.keys(grupo).some((n) => /-(rounded|sharp)$/.test(n))).toBe(false)
    expect(await cargar('airplanemode-active')).toBe(await cargar('flight'))
  })
})
