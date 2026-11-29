<!--
  Una transacción con tarjeta en un diálogo (ADR-075). Las relacionadas se
  abren en el mismo diálogo y «Volver» regresa a la anterior.
-->
<template>
  <Dialog :visible="visible" modal :header="titulo" class="w-[min(42rem,calc(100vw-1rem))]" @update:visible="cerrar">
    <div class="flex flex-col gap-3">
      <Button v-if="pila.length > 1" label="Volver" severity="secondary" text size="small" class="self-start" @click="pila.pop()">
        <template #icon><icon name="arrow-back" class="mr-1" /></template>
      </Button>
      <TransaccionDetalle v-if="actual" :key="actual" :empresa="empresa" :id="actual" @abrir="(id: string) => pila.push(id)" @devuelto="emit('devuelto')" />
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import TransaccionDetalle from './TransaccionDetalle.vue'

const props = defineProps<{ visible: boolean; empresa: number; id: string | null }>()
const emit = defineEmits<{
  'update:visible': [visible: boolean]
  /** Se intentó una devolución. */
  devuelto: []
}>()

const pila = ref<string[]>([])
const actual = computed(() => pila.value.at(-1) ?? null)
const titulo = computed(() => (pila.value.length > 1 ? 'Transacción relacionada' : 'Transacción con tarjeta'))

watch(
  () => [props.visible, props.id] as const,
  ([visible, id]) => {
    if (visible && id) pila.value = [id]
  },
  { immediate: true },
)

function cerrar(v: boolean) {
  if (!v) pila.value = []
  emit('update:visible', v)
}
</script>
