<!--
  Paginado de una lista paginada en el servidor: los botones y el selector de
  filas; a su derecha, el rango que se ve y el total («1–25 de 340»).
-->
<template>
  <Paginator
    :rows="rows"
    :first="first"
    :total-records="totalRecords"
    :rows-per-page-options="rowsPerPageOptions"
    :template="PLANTILLA"
    @page="emit('page', $event)"
  >
    <template #end>
      <span class="ml-2 text-sm text-muted-color tabular-nums">{{ inicio }}–{{ fin }} de {{ masDe ? "más de " : "" }}{{ totalRecords }}</span>
    </template>
  </Paginator>
</template>

<script setup lang="ts">
import { computed } from "vue";

/** Debajo de `md` solo anterior y siguiente: el rango ya dice dónde se está. */
const PLANTILLA = {
  "767px": "PrevPageLink NextPageLink RowsPerPageDropdown",
  default: "FirstPageLink PrevPageLink PageLinks NextPageLink LastPageLink RowsPerPageDropdown",
};

const props = defineProps<{ rows: number; first: number; totalRecords: number; rowsPerPageOptions: number[]; masDe?: boolean }>();

const emit = defineEmits<{ page: [e: { page: number; rows: number }] }>();

const inicio = computed(() => (props.totalRecords ? props.first + 1 : 0));
const fin = computed(() => Math.min(props.first + props.rows, props.totalRecords));
</script>
