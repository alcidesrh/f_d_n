import { describe, expect, it } from 'vitest'
import { acentoPersonalizado, codificar, decodificar, esPersonalizado, fondoPersonalizado, leerOklch, texto } from './personalizado.ts'
import { AJUSTES, ajustesDeLaCuenta, conAjustes, deFabrica, esOpcion, normalizar, variablesCss } from './ajustes.ts'

const claridad = (css: string) => Number(/^oklch\(([\d.]+) /.exec(css)?.[1])

describe('leer un color en oklch', () => {
  it('acepta las formas habituales', () => {
    expect(leerOklch('oklch(62% 0.15 250)')).toEqual({ l: 0.62, c: 0.15, h: 250 })
    expect(leerOklch('oklch(0.62 0.15 250deg)')).toEqual({ l: 0.62, c: 0.15, h: 250 })
    expect(leerOklch('  OKLCH( 0.62 0.15 250 / 0.5 ) ')).toEqual({ l: 0.62, c: 0.15, h: 250 })
    expect(leerOklch('62 0.15 250')).toEqual({ l: 0.62, c: 0.15, h: 250 })
    expect(leerOklch('oklch(50.8% 0.118 165.612)')).toEqual({ l: 0.508, c: 0.118, h: 166 })
    expect(leerOklch('oklch(60% 0.1 -30)')).toEqual({ l: 0.6, c: 0.1, h: 330 })
  })

  it('rechaza lo que no es un color', () => {
    for (const t of ['', 'azul', '#3366ff', 'oklch(0.6 0.1)', 'oklch(0.6 0.1 250 0.3)', 'oklch(150% 0.1 250)', 'oklch(0.6 x 250)', 'oklch(0.6 0.9 250)']) expect(leerOklch(t), t).toBeNull()
  })
})

describe('guardarlo en la cuenta', () => {
  it('ida y vuelta, en el formato que la cuenta acepta', () => {
    const codigo = codificar({ l: 0.62, c: 0.15, h: 250 })
    expect(codigo).toBe('oklch-620-150-250')
    expect(codigo).toMatch(/^[a-z0-9][a-z0-9-]{0,39}$/)
    expect(decodificar(codigo)).toEqual({ l: 0.62, c: 0.15, h: 250 })
    expect(codificar({ l: 1, c: 0.4, h: 360 })).toBe('oklch-1000-400-0')
  })

  it('no toma por color lo que no lo es', () => {
    for (const v of ['jade', 'oklch-2000-100-100', 'oklch-500-900-100', 'oklch-500-100-400', 'oklch-5-5', 42, null]) expect(esPersonalizado(v), String(v)).toBe(false)
  })

  it('texto para volver a editarlo', () => {
    expect(texto({ l: 0.62, c: 0.15, h: 250 })).toBe('oklch(62% 0.15 250)')
    expect(leerOklch(texto({ l: 0.508, c: 0.118, h: 166 }))).toEqual({ l: 0.508, c: 0.118, h: 166 })
  })
})

describe('el par del otro modo', () => {
  it('un acento oscuro es el del modo claro; el del oscuro sale más claro', () => {
    const a = acentoPersonalizado({ l: 0.5, c: 0.15, h: 250 })
    expect(a.claro).toBe('oklch(0.5 0.15 250)')
    expect(claridad(a.noche)).toBeGreaterThan(0.7)
    expect(claridad(a.suave)).toBeGreaterThan(0.9)
    expect(claridad(a.sobreNoche)).toBeLessThan(0.3)
  })

  it('un acento claro es el del modo oscuro; el del claro sale más oscuro', () => {
    const a = acentoPersonalizado({ l: 0.8, c: 0.13, h: 30 })
    expect(a.noche).toBe('oklch(0.8 0.13 30)')
    expect(claridad(a.claro)).toBeLessThan(0.6)
  })

  it('un fondo claro es el del modo claro, y al revés', () => {
    const claro = fondoPersonalizado({ l: 0.95, c: 0.03, h: 80 })
    expect(claro.claro).toBe('oklch(0.95 0.03 80)')
    expect(claridad(claro.oscuro)).toBeLessThan(0.3)
    const oscuro = fondoPersonalizado({ l: 0.2, c: 0.05, h: 280 })
    expect(oscuro.oscuro).toBe('oklch(0.2 0.05 280)')
    expect(claridad(oscuro.claro)).toBeGreaterThan(0.9)
  })
})

describe('en los ajustes', () => {
  it('el acento y los fondos de zona aceptan un color personalizado; los demás no', () => {
    for (const c of ['acento', 'centro', 'barras', 'cabecera'] as const) expect(esOpcion(c, 'oklch-620-150-250'), c).toBe(true)
    expect(esOpcion('tono', 'oklch-620-150-250')).toBe(false)
    expect(esOpcion('acento', 'oklch-620-150')).toBe(false)
    expect(AJUSTES.tono.libre).toBeUndefined()
  })

  it('escribe los parámetros del acento personalizado en los dos modos', () => {
    const css = variablesCss({ ...deFabrica(), acento: 'oklch-500-150-250' })
    expect(css['--ap-acento']).toBe('oklch(0.5 0.15 250)')
    expect(Object.keys(css).sort()).toEqual(['--ap-acento', '--ap-acento-noche', '--ap-acento-noche-suave', '--ap-acento-suave', '--ap-sobre-acento-noche'])
  })

  it('escribe el fondo de la zona personalizado en los dos modos', () => {
    const css = variablesCss({ ...deFabrica(), barras: 'oklch-950-30-80' })
    expect(css['--ap-barras-claro']).toBe('oklch(0.95 0.03 80)')
    expect(claridad(css['--ap-barras-oscuro']!)).toBeLessThan(0.3)
  })

  it('se guarda y se recupera de la cuenta', () => {
    const ajustes = { ...deFabrica(), acento: 'oklch-500-150-250' as const, centro: 'oklch-970-20-90' as const }
    expect(ajustesDeLaCuenta(conAjustes({}, ajustes))).toEqual(ajustes)
    expect(normalizar({ acento: 'oklch-abc' }).acento).toBe('jade')
  })
})
