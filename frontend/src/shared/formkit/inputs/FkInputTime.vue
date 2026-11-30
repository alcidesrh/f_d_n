<template>
  <!-- Hora nativa: el valor ya es `HH:mm` ("" al vaciarla), sin pasar por un Date ni por zonas. -->
  <InputText
    v-bind="context.attrs"
    type="time"
    :model-value="context._value"
    :id="context.id"
    :name="context.node.name"
    :disabled="disabled"
    :invalid="invalid"
    :class="[context.classes.input, 'tabular-nums']"
    @update:model-value="update"
    @blur="blur"
  />
</template>
<script setup lang="ts">
import type { FormKitFrameworkContext } from '@formkit/core'
import { useFormKitInput } from '@/shared/formkit/useFormKitInput'

defineOptions({ name: 'FkInputTime' })

const props = defineProps<{ context: FormKitFrameworkContext }>()
const { context, update, blur, invalid, disabled } = useFormKitInput(props)
</script>
