import { describe, expect, it, vi } from 'vitest'

// El plugin real de Capacitor es un Proxy que responde a cualquier propiedad,
// también a `then`: una llamada nativa que en el teléfono nunca termina.
vi.mock('@capacitor/push-notifications', () => ({
  PushNotifications: new Proxy(
    {},
    {
      get: (_, prop) => (prop === 'checkPermissions' ? async () => ({ receive: 'granted' }) : () => new Promise(() => {})),
    },
  ),
}))

vi.mock('@/core/http', () => ({
  http: { get: vi.fn(async () => ({ disponible: true, mio: false })), post: vi.fn() },
  request: vi.fn(async () => undefined),
}))

describe('revisarNativo', () => {
  it('termina aunque el plugin parezca una promesa (sin token, queda por activar)', async () => {
    const { revisarNativo } = await import('../pushNativo')
    await expect(revisarNativo()).resolves.toBe('apagadas')
  }, 2000)
})
