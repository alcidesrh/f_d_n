import { test, expect, type Page } from '@playwright/test'

/**
 * Mapa de tarifas (`/tarifas/mapa`) contra el stack levantado: los números de
 * tarifas salen sin interruptor, el diálogo del trayecto filtra por empresa y
 * una tarifa se crea, se cambia en línea y se borra sin salir de la pantalla.
 * Crea y borra una tarifa de prueba en Guatemala → El Progreso.
 *
 * Necesita la cuenta de pruebas de `.env.e2e.local` (`make e2e-usuario`), con
 * `tarifa.editar` y `tarifa.eliminar`:
 *   npm run test:e2e -- tarifas-mapa
 */
const USER = process.env.E2E_ADMIN_USER ?? 'admin'
const PASSWORD = process.env.E2E_ADMIN_PASSWORD
/** Dónde dejar las capturas (opcional): `E2E_CAPTURAS=/tmp/capturas`. */
const CAPTURAS = process.env.E2E_CAPTURAS

test.skip(!PASSWORD, 'Falta E2E_ADMIN_PASSWORD (make e2e-usuario)')

async function capturar(page: Page, nombre: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/${nombre}.png` })
}

async function elegir(page: Page, campo: string, texto: string, opcion: string) {
  await page.getByRole('combobox', { name: campo, exact: true }).fill(texto)
  await page.getByRole('option', { name: opcion, exact: true }).click()
}

async function entrar(page: Page) {
  await page.goto('/login')
  await page.getByPlaceholder('Usuario').fill(USER)
  await page.getByPlaceholder('Contraseña').fill(PASSWORD!)
  await page.getByRole('button', { name: /Iniciar sesión|Aceptar/ }).click()
  await expect(page).not.toHaveURL(/\/login$/, { timeout: 30_000 })
}

test.describe('en el teléfono', () => {
  test.use({ viewport: { width: 375, height: 812 } })

  test('la lista del trayecto no desborda la página y sus íconos se ven', async ({ page }) => {
    await entrar(page)
    await page.goto('/tarifas/mapa')
    await elegir(page, 'Origen', 'Guatemala', 'Guatemala')
    await elegir(page, 'Destino', 'El Progreso', 'El Progreso, Guastatoya')
    await page.locator('.tarifa-indicador__boton').click()
    const dialogo = page.getByRole('dialog')
    await expect(dialogo.getByRole('button', { name: 'Nueva tarifa' })).toBeVisible()
    await expect(dialogo.getByRole('button', { name: 'Ver el detalle' }).first()).toBeInViewport()
    const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(desborde).toBeLessThanOrEqual(0)
    await capturar(page, '6-telefono')
  })
})

test('tarifas de un trayecto: filtro por empresa, alta, cambio en línea y borrado', async ({ page }) => {
  test.setTimeout(90_000)
  await entrar(page)

  await page.goto('/tarifas/mapa')
  await expect(page.getByRole('application', { name: 'Mapa de tarifas' })).toBeVisible()
  // Sin «Nueva tarifa» junto a los selectores ni el interruptor de tarifas.
  await expect(page.getByRole('button', { name: 'Nueva tarifa' })).toHaveCount(0)
  await expect(page.locator('#tarifas-mapa')).toHaveCount(0)
  await expect(page.locator('.maplibregl-canvas')).toBeVisible()
  await capturar(page, '1-inicio')

  // Una ruta: sus números salen solos.
  await elegir(page, 'Ruta', 'Guatemala-Santa', 'Guatemala-Santa Elena')
  await expect(page.locator('.tarifa-indicador__boton').first()).toBeVisible({ timeout: 15_000 })
  await capturar(page, '2-ruta')
  await page.getByRole('combobox', { name: 'Ruta', exact: true }).fill('')
  await page.keyboard.press('Escape')

  // Un trayecto suelto con tarifas.
  await elegir(page, 'Origen', 'Guatemala', 'Guatemala')
  await elegir(page, 'Destino', 'El Progreso', 'El Progreso, Guastatoya')
  const indicador = page.locator('.tarifa-indicador__boton')
  await expect(indicador).toHaveCount(1, { timeout: 15_000 })
  const antes = Number(await indicador.textContent())
  await indicador.click()

  const dialogo = page.getByRole('dialog')
  await expect(dialogo.getByText('Guatemala → El Progreso, Guastatoya')).toBeVisible()
  const filas = dialogo.locator('.p-datatable-tbody > tr:not(.p-datatable-row-expansion)')
  await expect(filas).toHaveCount(antes)
  await capturar(page, '3-lista')

  // Sin ninguna empresa marcada no queda ninguna (tampoco las que rigen para todas) y el número del mapa baja a 0.
  const casillas = dialogo.getByRole('group', { name: 'Empresas' }).getByRole('checkbox')
  const n = await casillas.count()
  for (let i = 0; i < n; i++) await casillas.nth(i).uncheck()
  await expect(dialogo.getByText('Ninguna tarifa de las empresas marcadas.')).toBeVisible()
  await expect(indicador).toHaveText('0')
  for (let i = 0; i < n; i++) await casillas.nth(i).check()
  await expect(filas).toHaveCount(antes)

  // Alta: origen y destino fijos.
  await dialogo.getByRole('button', { name: 'Nueva tarifa' }).click()
  const form = dialogo.getByRole('form', { name: 'Nueva tarifa' })
  await expect(form.getByRole('textbox').first()).toBeDisabled()
  await form.getByLabel('Hora desde').fill('05:15')
  await form.getByLabel('Hora hasta').fill('05:45')
  await form.locator('.p-inputnumber input').fill('12.34')
  await capturar(page, '4-alta')
  await form.getByRole('button', { name: 'Guardar tarifa' }).click()
  await expect(page.getByText('Tarifa creada')).toBeVisible()
  await expect(filas).toHaveCount(antes + 1)
  await expect(indicador).toHaveText(String(antes + 1))

  // La nueva rige desde ahora: es la primera. Dos cambios en línea seguidos: la
  // lectura que pide el primero no pisa ni pierde el segundo.
  const nueva = filas.first()
  await expect(nueva.getByLabel('Precio')).toHaveValue('12.34')
  await nueva.getByLabel('Hora hasta').fill('06:10')
  await nueva.getByLabel('Hora hasta').blur()
  await nueva.getByLabel('Precio').fill('13.5')
  await nueva.getByLabel('Precio').press('Enter')
  await expect(page.getByText('Cambio guardado').first()).toBeVisible()
  await expect(nueva.getByLabel('Precio')).toHaveValue('13.50')
  await expect(nueva.getByLabel('Hora hasta')).toHaveValue('06:10')

  // Guardados de verdad: al volver a abrir, con lo que leyó del servidor.
  await page.keyboard.press('Escape')
  await expect(dialogo).toHaveCount(0)
  await indicador.click()
  await expect(filas.first().getByLabel('Precio')).toHaveValue('13.50')
  await expect(filas.first().getByLabel('Hora hasta')).toHaveValue('06:10')

  // Detalle: sin «Editar»; quien la registró es el usuario de la sesión.
  await nueva.getByRole('button', { name: 'Ver el detalle' }).click()
  const detalle = dialogo.locator('.p-datatable-row-expansion').first()
  await expect(detalle.getByText('Registró')).toBeVisible()
  await expect(detalle.getByRole('button', { name: 'Editar' })).toHaveCount(0)
  await capturar(page, '5-detalle')

  // Borrar.
  await nueva.getByRole('button', { name: 'Borrar la tarifa' }).click()
  await page.getByRole('alertdialog').getByRole('button', { name: 'Borrar' }).click()
  await expect(page.getByText('Tarifa borrada')).toBeVisible()
  await expect(filas).toHaveCount(antes)
  await expect(indicador).toHaveText(String(antes))
})

/** El punto de un enclave: el chip con su nombre va 8 px a su derecha. */
async function pulsarEnclave(page: Page, nombre: string) {
  const caja = (await page.locator('.mapa-chip', { hasText: new RegExp(`^${nombre}$`) }).boundingBox())!
  await page.mouse.click(caja.x - 8, caja.y + caja.height / 2)
}

test('Enclave tarifas: los enclaves con tarifas en común, sus números y otro clic que limpia', async ({ page }) => {
  await entrar(page)
  await page.goto('/tarifas/mapa')
  await elegir(page, 'Origen', 'Guatemala', 'Guatemala')

  await page.getByText('Enclave tarifas', { exact: true }).click()
  await expect(page.getByRole('combobox', { name: 'Origen', exact: true })).toHaveValue('')
  await expect(page.locator('.mapa-chip', { hasText: /^San Luis$/ })).toBeVisible()
  await capturar(page, '7-enclave-nombres')

  await pulsarEnclave(page, 'San Luis')
  await expect(page.getByText(/^San Luis: tarifas con \d+ enclaves?\./)).toBeVisible()
  // Con Guatemala hay tarifas en los dos sentidos: dos números sobre la misma línea.
  await expect(page.getByRole('button', { name: /^Guatemala → San Luis: \d+ tarifas?$/ })).toBeVisible()
  const vuelta = page.getByRole('button', { name: /^San Luis → Guatemala: \d+ tarifas?$/ })
  await expect(vuelta).toBeVisible()
  // Solo llevan nombre el elegido y los enclaves con los que tiene tarifas.
  await expect(page.locator('.mapa-chip', { hasText: /^Guatemala$/ })).toBeVisible()
  await expect(page.locator('.mapa-chip', { hasText: /^Esquipulas$/ })).toHaveCount(0)
  await capturar(page, '8-enclave-elegido')

  await vuelta.click()
  await expect(page.getByRole('dialog')).toContainText('San Luis → Guatemala')
  await page.keyboard.press('Escape')
  await expect(page.getByRole('dialog')).toBeHidden()

  await pulsarEnclave(page, 'San Luis')
  await expect(page.locator('.tarifa-indicador__boton')).toHaveCount(0)
  await expect(page.getByText('Clic en un enclave para ver con cuáles tiene tarifas.')).toBeVisible()
})
