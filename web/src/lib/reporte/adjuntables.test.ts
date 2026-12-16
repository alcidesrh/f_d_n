import { describe, expect, it } from 'vitest'
import { pantalla, PANTALLAS } from '#lib/pantallas.ts'
import { REPORTES_ADJUNTABLES } from './adjuntables.ts'

describe('reportes que se adjuntan desde el chat', () => {
  it('cada uno es una pantalla con la misma capacidad', () => {
    for (const r of REPORTES_ADJUNTABLES) {
      const p = PANTALLAS.find((x) => x.path === r.ruta)
      expect(p, r.ruta).toBeDefined()
      expect(pantalla(p!.name)?.capacidad).toBe(r.capacidad)
    }
  })
})
