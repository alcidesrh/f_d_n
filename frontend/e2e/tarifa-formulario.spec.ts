import { test, expect, type Page } from '@playwright/test'

/**
 * Formulario genérico de una tarifa (`/form/BoletoTarifa/:id`) contra el stack
 * levantado: el horario se edita con un input de hora y se guarda como `HH:mm`
 * por GraphQL (escalar `Time`). Cambia `horaHasta` de una tarifa y la deja
 * como estaba.
 *
 * Necesita la cuenta de pruebas de `.env.e2e.local` (`make e2e-usuario`), con
 * `tarifa.editar`; otra tarifa: `E2E_TARIFA=<id>`.
 *   npm run test:e2e -- tarifa-formulario
 */
const USER = process.env.E2E_ADMIN_USER ?? 'admin'
const PASSWORD = process.env.E2E_ADMIN_PASSWORD
const TARIFA = process.env.E2E_TARIFA ?? '33'
/** Dónde dejar las capturas (opcional): `E2E_CAPTURAS=/tmp/capturas`. */
const CAPTURAS = process.env.E2E_CAPTURAS

test.skip(!PASSWORD, 'Falta E2E_ADMIN_PASSWORD (make e2e-usuario)')

async function capturar(page: Page, nombre: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` })
}

async function entrar(page: Page) {
  await page.goto('/login')
  await page.getByPlaceholder('Usuario').fill(USER)
  await page.getByPlaceholder('Contraseña').fill(PASSWORD!)
  await page.getByRole('button', { name: /Iniciar sesión|Aceptar/ }).click()
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 30_000 })
}

/** Guarda el formulario y espera la mutación: sin errores de GraphQL. */
async function guardar(page: Page) {
  const respuesta = page.waitForResponse((r) => r.url().includes('/graphql') && (r.request().postData() ?? '').includes('updateBoletoTarifa'))
  await page.getByRole('button', { name: 'Guardar', exact: true }).click()
  const cuerpo = await (await respuesta).json()
  expect(cuerpo.errors, JSON.stringify(cuerpo.errors)).toBeUndefined()
}

test('el horario de una tarifa se guarda desde el formulario genérico', async ({ page }) => {
  test.setTimeout(60_000)
  await entrar(page)

  await page.goto(`/form/BoletoTarifa/${TARIFA}`)
  // El label sale de la configuración del formulario: «Hora hasta» o «HoraHasta».
  const hasta = page.getByLabel(/^hora ?hasta$/i)
  await expect(hasta).toHaveAttribute('type', 'time', { timeout: 15_000 })
  const antes = await hasta.inputValue()
  const nueva = antes === '13:45' ? '13:50' : '13:45'

  await hasta.fill(nueva)
  await capturar(page, 'tarifa-formulario')
  await guardar(page)

  await page.reload()
  await expect(hasta).toHaveValue(nueva, { timeout: 15_000 })

  // Como estaba (vacía: sin ese extremo, va como null).
  await hasta.fill(antes)
  await guardar(page)
  await page.reload()
  await expect(hasta).toHaveValue(antes, { timeout: 15_000 })
})
