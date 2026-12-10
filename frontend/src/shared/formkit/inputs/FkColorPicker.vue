<template>
  <PaletaColores v-if="inline" :model-value="color" :paso="paso" :aria-label="String(context.label ?? 'Color')" @update:model-value="update" />
  <div v-else class="flex w-full items-center gap-1" :class="context.classes.input">
    <button
      :id="context.id"
      type="button"
      class="p-inputtext flex min-w-0 flex-1 items-center gap-2 text-left"
      :class="{ 'p-invalid': invalid }"
      :name="context.node.name"
      :disabled="disabled"
      aria-haspopup="dialog"
      @click="toggle"
    >
      <span v-if="color" class="muestra" :style="{ '--muestra': tono(color, paso) }" aria-hidden="true" />
      <span class="flex-1 truncate" :class="{ 'text-muted-color': !color }">
        {{ color ? etiquetaRampa(color) : placeholder }}
      </span>
      <icon name="keyboard-arrow-down" color="text-muted-color" />
    </button>
    <Button
      v-if="showClear && color && !disabled"
      type="button"
      text
      rounded
      severity="secondary"
      aria-label="Quitar color"
      @click="clear"
    >
      <template #icon><icon name="close" /></template>
    </Button>
    <Popover ref="popover" @hide="blur">
      <div class="w-[min(19rem,calc(100vw-3rem))]">
        <PaletaColores :model-value="color" :paso="paso" :aria-label="String(context.label ?? 'Color')" autofocus @select="onSelect" />
      </div>
    </Popover>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FormKitFrameworkContext } from '@formkit/core'
import { etiquetaRampa, pasoMuestra, tono } from '@/core/color/rampas'
import PaletaColores from '@/shared/color/PaletaColores.vue'
import { useFormKitInput } from '@/shared/formkit/useFormKitInput'

defineOptions({ name: 'FkColorPicker' })

/**
 * Selector de color para el escalar `Color` del backend (`#[Color]`, p. ej.
 * `Empresa.color`): el valor es el nombre de una rampa de la paleta (`blue`),
 * que sigue sola al modo claro u oscuro; ver `core/color/rampas.ts`.
 *
 * Attrs: `placeholder`, `inline` (muestras siempre visibles, sin popover),
 * `showClear` (por defecto `true`), `paso` (intensidad de las muestras: el paso
 * de la rampa, 50–950; por defecto `PASO_MUESTRA`, 600).
 */
const props = defineProps<{ context: FormKitFrameworkContext }>()
const { context, update, blur, invalid, disabled } = useFormKitInput(props)

const popover = ref<{ toggle: (e: Event) => void; hide: () => void } | null>(null)

const inline = computed(
  () => props.context.attrs.inline === true || props.context.attrs.inline === '',
)
const placeholder = computed(
  () => (props.context.attrs.placeholder as string | undefined) ?? 'Selecciona un color…',
)
const showClear = computed(() => props.context.attrs.showClear !== false)
const paso = computed(() => pasoMuestra(props.context.attrs.paso))

/** La rampa elegida; vacío (`''`, `null`) es sin color. Un valor fuera de la paleta se muestra tal cual. */
const color = computed<string | null>(() => {
  const value = context.value._value as unknown
  return typeof value === 'string' && value ? value : null
})

function toggle(event: Event) {
  popover.value?.toggle(event)
}

function onSelect(valor: string) {
  update(valor)
  popover.value?.hide()
}

function clear() {
  update(null)
}
</script>

<style scoped>
.muestra {
  flex: none;
  width: 1.125rem;
  height: 1.125rem;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--muestra) 70%, var(--p-surface-950));
  background: var(--muestra);
}
</style>
