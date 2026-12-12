<!--
  Filtro de empresas con casillas: «Todas» (ninguna marcada, lo de siempre) o
  las que se marquen; marcarlas todas una por una vuelve a «Todas»
  (`elegirEmpresas`). Con `colores`, cada empresa lleva la muestra de su color
  (el del fondo de sus fichas en el calendario). Lo usan las salidas, los
  boletos y la venta; la pantalla decide si se muestra (con una sola empresa
  no hace falta).
-->
<template>
  <div class="empresas" role="group" aria-label="Empresas">
    <label class="empresa">
      <Checkbox :model-value="!modelo.length" binary @update:model-value="modelo = []" />
      Todas
    </label>
    <label v-for="e in empresas" :key="e.id" class="empresa">
      <Checkbox :model-value="modelo" :value="e.id" @update:model-value="marcar" />
      <span v-if="colores && e.color" class="empresa__tono" :style="{ '--muestra': tonoEmpresa(e.color, 200), '--muestra-borde': tonoEmpresa(e.color, 400) }" aria-hidden="true" />
      {{ e.nombre }}
    </label>
  </div>
</template>

<script setup lang="ts">
import { elegirEmpresas } from "@/core/empresa/casillas";
import { tonoEmpresa } from "@/core/empresa/color";

const props = defineProps<{ empresas: ReadonlyArray<{ id: number; nombre: string; color?: string | null }>; colores?: boolean }>();
/** Las marcadas; vacío = «Todas». */
const modelo = defineModel<number[]>({ required: true });

const marcar = (v: number[]) =>
  (modelo.value = elegirEmpresas(
    v,
    props.empresas.map((e) => e.id),
  ));
</script>

<style scoped>
.empresas {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem 1.25rem;
}
.empresa {
  display: inline-flex;
  align-items: center;
  gap: 0.375rem;
  font-size: 0.875rem;
  cursor: pointer;
}
/* El color de la empresa, unos pasos más intenso que el de sus fichas para verse como muestra (rampa: se invierte sola). */
.empresa__tono {
  width: 0.75rem;
  height: 0.75rem;
  flex: none;
  border: 1px solid var(--muestra-borde);
  border-radius: 0.2rem;
  background: var(--muestra);
}
</style>
