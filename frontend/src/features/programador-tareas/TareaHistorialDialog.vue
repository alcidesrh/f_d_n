<!-- Las últimas corridas de una tarea (ADR-081): cuándo, cuánto, cómo terminó y quién la pidió. -->
<template>
  <Dialog :visible="tarea !== null" modal :header="tarea ? `Historial: ${tarea.nombre}` : ''" :style="{ width: 'min(52rem, 96vw)' }" @update:visible="(v) => !v && emit('cerrar')">
    <Skeleton v-if="cargando && !corridas.length" height="12rem" />
    <p v-else-if="!corridas.length" class="m-0 text-sm text-muted-color">Sin corridas en los últimos {{ dias }} días.</p>
    <ul v-else class="m-0 flex list-none flex-col p-0">
      <li v-for="(c, i) in corridas" :key="i" class="corrida">
        <Tag :value="ETIQUETA[c.resultado].etiqueta" :severity="ETIQUETA[c.resultado].severidad" class="!text-xs" />
        <div class="min-w-0 flex-1">
          <span class="block text-sm">
            {{ fecha(c.inicio) }}<template v-if="c.duracionMs !== null"> · {{ duracion(c.duracionMs) }}</template>
            <span class="text-muted-color"> · {{ c.quien ? `a mano, ${c.quien}` : "por el horario" }}</span>
          </span>
          <span v-if="c.error" class="block break-words text-xs text-red-600">{{ c.error }}</span>
          <span v-else-if="describirResumen(c.resumen)" class="block break-words text-xs text-muted-color">{{ describirResumen(c.resumen) }}</span>
        </div>
      </li>
    </ul>
    <template #footer>
      <Button label="Actualizar" severity="secondary" text :loading="cargando" @click="cargar" />
      <Button label="Cerrar" @click="emit('cerrar')" />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { ref, watch } from "vue";
import { notify } from "@/core/notify";
import { describirResumen, duracion, fetchHistorial, type Corrida, type TareaProgramada } from "@/core/programador/tareas";

const props = defineProps<{ tarea: TareaProgramada | null; dias: number }>();
const emit = defineEmits<{ cerrar: [] }>();

const corridas = ref<Corrida[]>([]);
const cargando = ref(false);

const ETIQUETA = {
  ok: { etiqueta: "Bien", severidad: "success" },
  error: { etiqueta: "Falló", severidad: "danger" },
  omitida: { etiqueta: "Omitida", severidad: "secondary" },
} as const;

const fecha = (iso: string) => new Intl.DateTimeFormat("es-GT", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", second: "2-digit" }).format(new Date(iso));

async function cargar() {
  if (!props.tarea) return;
  cargando.value = true;
  try {
    corridas.value = (await fetchHistorial(props.tarea.codigo, 200)).corridas;
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    cargando.value = false;
  }
}

watch(
  () => props.tarea?.codigo,
  () => {
    corridas.value = [];
    void cargar();
  },
  { immediate: true },
);
</script>

<style scoped>
.corrida {
  display: flex;
  align-items: flex-start;
  gap: 0.5rem;
  padding: 0.375rem 0;
  border-top: 1px solid var(--p-content-border-color);
}
.corrida:first-child {
  border-top: 0;
}
</style>
