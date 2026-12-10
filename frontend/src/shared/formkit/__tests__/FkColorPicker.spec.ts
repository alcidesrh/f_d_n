import { afterEach, beforeAll, describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { defaultConfig, plugin as formkitPlugin } from '@formkit/vue'
import PrimeVue from 'primevue/config'
import formkitConfig, { precargarInputs } from '@/shared/formkit/config'
import type { FormKitSchemaNode } from '@formkit/core'
import { PASO_MUESTRA, RAMPAS } from '@/core/color/rampas'

if (typeof window.matchMedia !== 'function') {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList
}

function mountForm(schema: FormKitSchemaNode[], initial: Record<string, unknown> = {}) {
  const formData = ref<Record<string, unknown>>(initial)
  const wrapper = mount(
    {
      template: `<FormKit type="form" v-model="formData" :actions="false"><FormKitSchema :schema="schema" /></FormKit>`,
      setup() {
        return { schema, formData }
      },
    },
    {
      attachTo: document.body,
      global: { plugins: [PrimeVue, [formkitPlugin, defaultConfig(formkitConfig())]] },
    },
  )
  return { wrapper, formData }
}

/** `delay` por defecto de FormKit entre `node.input()` y el commit del valor. */
const COMMIT_MS = 20

async function adelantar(ms: number) {
  vi.advanceTimersByTime(ms)
  await flushPromises()
}

describe('FkColorPicker', () => {
  beforeAll(() => precargarInputs())
  afterEach(() => {
    vi.useRealTimers()
  })

  it('modo inline: una muestra por rampa; elegir una exporta su nombre como valor', async () => {
    const { wrapper, formData } = mountForm([
      { $formkit: 'ColorPicker', name: 'color', inline: true },
    ] as unknown as FormKitSchemaNode[])
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await flushPromises()

    const muestras = wrapper.findAll('button[role="radio"]')
    expect(muestras.map((m) => m.attributes('data-color'))).toEqual(RAMPAS.map((r) => r.valor))
    expect(wrapper.text()).toContain('Sin color')

    await wrapper.find('button[data-color="emerald"]').trigger('click')
    await adelantar(COMMIT_MS)

    expect(formData.value.color).toBe('emerald')
    expect(wrapper.find('button[data-color="emerald"]').attributes('aria-checked')).toBe('true')
    expect(wrapper.find('button[data-color="blue"]').attributes('aria-checked')).toBe('false')
    expect(wrapper.text()).toContain('Esmeralda')
    wrapper.unmount()
  })

  it('modo inline: las flechas recorren las muestras con un solo punto de Tab', async () => {
    const { wrapper } = mountForm(
      [{ $formkit: 'ColorPicker', name: 'color', inline: true }] as unknown as FormKitSchemaNode[],
      { color: 'stone' },
    )
    await flushPromises()

    const tabulables = () => wrapper.findAll('button[role="radio"]').filter((m) => m.attributes('tabindex') === '0')
    expect(tabulables().map((m) => m.attributes('data-color'))).toEqual(['stone'])

    await wrapper.find('[role="radiogroup"]').trigger('keydown', { key: 'ArrowRight' })
    expect(tabulables().map((m) => m.attributes('data-color'))).toEqual(['blue'])
    await wrapper.find('[role="radiogroup"]').trigger('keydown', { key: 'End' })
    expect(tabulables().map((m) => m.attributes('data-color'))).toEqual(['stone'])
    wrapper.unmount()
  })

  it('modo popover: muestra el color hidratado con su nombre y permite quitarlo', async () => {
    const { wrapper, formData } = mountForm(
      [{ $formkit: 'ColorPicker', name: 'color', label: 'Color' }] as unknown as FormKitSchemaNode[],
      { color: 'orange' },
    )
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    await flushPromises()

    const trigger = wrapper.find('button[aria-haspopup="dialog"]')
    expect(trigger.text()).toContain('Naranja')
    expect(trigger.find('.muestra').attributes('style')).toContain(`var(--p-orange-${PASO_MUESTRA})`)

    await wrapper.find('button[aria-label="Quitar color"]').trigger('click')
    await adelantar(COMMIT_MS)

    expect(formData.value.color).toBeNull()
    expect(wrapper.find('button[aria-haspopup="dialog"]').text()).toContain('Selecciona un color…')
    expect(wrapper.find('button[aria-label="Quitar color"]').exists()).toBe(false)
    wrapper.unmount()
  })

  it('el attr `paso` cambia la intensidad de las muestras; uno que no es de la rampa vuelve al de fábrica', async () => {
    const intensa = mountForm(
      [{ $formkit: 'ColorPicker', name: 'color', inline: true, paso: 800 }] as unknown as FormKitSchemaNode[],
      { color: 'teal' },
    )
    const otra = mountForm(
      [{ $formkit: 'ColorPicker', name: 'color', paso: 550 }] as unknown as FormKitSchemaNode[],
      { color: 'teal' },
    )
    await flushPromises()

    expect(intensa.wrapper.find('button[data-color="red"]').attributes('style')).toContain('var(--p-red-800)')
    expect(otra.wrapper.find('.muestra').attributes('style')).toContain(`var(--p-teal-${PASO_MUESTRA})`)
    intensa.wrapper.unmount()
    otra.wrapper.unmount()
  })

  it('un valor fuera de la paleta (dato viejo) se muestra tal cual', async () => {
    const { wrapper } = mountForm(
      [{ $formkit: 'ColorPicker', name: 'color' }] as unknown as FormKitSchemaNode[],
      { color: 'zinc' },
    )
    await flushPromises()

    expect(wrapper.find('button[aria-haspopup="dialog"]').text()).toContain('zinc')
    wrapper.unmount()
  })
})
