<!--
  Filtro de estados de las salidas con casillas (En ruta, Abordando, Programada,
  Finalizada, Anulada): lo marcado es lo que se ve. Siempre queda una marcada:
  la última no se puede quitar (`disabled`), porque sin ninguna el backend
  devolvería todos los estados, anuladas incluidas.
-->
<template>
  <div class="estados" role="group" aria-label="Estados de la salida">
    <label v-for="e in ESTADOS" :key="e.valor" class="estado">
      <Checkbox :model-value="modelo.includes(e.valor)" binary :disabled="modelo.length === 1 && modelo.includes(e.valor)" @update:model-value="(marcada: boolean) => marcar(e.valor, marcada)" />
      {{ e.etiqueta }}
    </label>
  </div>
</template>

<script setup lang="ts">
import { ESTADOS, marcarEstado } from "@/core/salida/filtro";
import type { EstadoSalida } from "@/core/salida/types";

/** Los estados que se ven. */
const modelo = defineModel<EstadoSalida[]>({ required: true });

function marcar(valor: EstadoSalida, marcada: boolean) {
  modelo.value = marcarEstado(modelo.value, valor, marcada);
}
</script>

<style scoped>
.estados {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
}
.estado {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  cursor: pointer;
}
</style>
