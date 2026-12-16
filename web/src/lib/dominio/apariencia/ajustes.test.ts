import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { AJUSTES, ajustesDeLaCuenta, CLAVES, conAjustes, deFabrica, esDeFabrica, GRUPOS, NOMBRES_CSS, normalizar, variablesCss, variablesDeFabrica } from './ajustes.ts'

const css = readFileSync(new URL('../../../app.css', import.meta.url), 'utf8')

describe('el catálogo de la apariencia', () => {
  it('cada rasgo está en un grupo del editor, una sola vez', () => {
    expect(GRUPOS.flatMap((g) => g.claves).sort()).toEqual([...CLAVES].sort())
  })

  it('el de fábrica de cada rasgo es una de sus opciones', () => {
    for (const c of CLAVES) expect(AJUSTES[c].opciones.map((o) => o.valor)).toContain(AJUSTES[c].fabrica)
  })

  it('los parámetros de fábrica son los de app.css', () => {
    const raiz = css.slice(css.indexOf(':root {'), css.indexOf('}', css.indexOf(':root {')))
    for (const [nombre, valor] of Object.entries(variablesDeFabrica())) {
      const linea = new RegExp(`${nombre}:\\s*([^;]+);`).exec(raiz)
      expect(linea?.[1]?.trim(), nombre).toBe(valor)
    }
  })

  it('todos los parámetros los lee algún token de app.css', () => {
    for (const nombre of NOMBRES_CSS) expect(css, nombre).toContain(`var(${nombre})`)
  })

  it('solo escribe lo que no es de fábrica', () => {
    expect(variablesCss(deFabrica())).toEqual({})
    expect(variablesCss({ ...deFabrica(), esquinas: 0, acento: 'violeta' })).toEqual({ '--ap-esquinas': '0', '--ap-acento-matiz': '295', '--ap-acento-croma': '1.25' })
  })

  it('lo guardado se limpia: opciones que ya no existen vuelven a la de fábrica', () => {
    const a = normalizar({ esquinas: 3, acento: 'violeta', texto: '16', otra: 1 })
    expect(a.esquinas).toBe(1)
    expect(a.acento).toBe('violeta')
    expect(a.texto).toBe(15)
    expect(esDeFabrica(normalizar(null))).toBe(true)
  })
})

describe('la apariencia en la cuenta', () => {
  it('guarda con el prefijo web sin tocar lo del frontend anterior', () => {
    const guardado = conAjustes({ modo: 'dark', esquinas: 1.5, modoWeb: 'claro' }, { ...deFabrica(), esquinas: 0.5 })
    expect(guardado).toMatchObject({ modo: 'dark', esquinas: 1.5, modoWeb: 'claro', webEsquinas: 0.5, webAcento: 'jade' })
    for (const [clave, valor] of Object.entries(guardado)) {
      expect(clave).toMatch(/^[a-z][a-zA-Z0-9]{0,39}$/)
      if (typeof valor === 'string') expect(valor).toMatch(/^[a-z0-9][a-z0-9-]{0,39}$/)
    }
  })

  it('lee solo lo de este frontend', () => {
    expect(ajustesDeLaCuenta({ modo: 'dark', esquinas: 2 })).toBeNull()
    expect(ajustesDeLaCuenta(null)).toBeNull()
    expect(ajustesDeLaCuenta({ webEsquinas: 2, webAcento: 'nada' })).toEqual({ ...deFabrica(), esquinas: 2 })
  })
})
