<!--
  Pasar de un boleto al otro de los elegidos en un diálogo que los muestra de
  a uno (Consultar, Bitácora): «‹ 2 de 5 ›», a la izquierda del pie.
-->
<template>
  <div class="mr-auto flex items-center gap-1" role="group" aria-label="Boletos elegidos">
    <Button text rounded size="small" severity="secondary" aria-label="Boleto anterior" v-tooltip.top="'Anterior'" :disabled="posicion <= 0" @click="emit('mover', -1)"><template #icon><icon name="chevron-left" /></template></Button>
    <span class="text-sm tabular-nums text-muted-color" aria-live="polite">{{ posicion + 1 }} de {{ total }}</span>
    <Button text rounded size="small" severity="secondary" aria-label="Boleto siguiente" v-tooltip.top="'Siguiente'" :disabled="posicion >= total - 1" @click="emit('mover', 1)"><template #icon><icon name="chevron-right" /></template></Button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ posicion: number; total: number }>()
const emit = defineEmits<{ mover: [delta: -1 | 1] }>()
</script>
