<!--
  La salida de una operación de consola (ADR-081). Mientras está en cola o
  corriendo se vuelve a pedir cada 2 s y baja sola al final.
-->
<template>
  <Dialog :visible="id !== null" modal :header="operacion ? operacion.titulo : 'Operación'" :style="{ width: 'min(60rem, 96vw)' }" @update:visible="(v) => !v && cerrar()">
    <div v-if="operacion" class="flex flex-col gap-2">
      <div class="flex flex-wrap items-center gap-2 text-sm">
        <Tag :value="ESTADO[operacion.estado].etiqueta" :severity="ESTADO[operacion.estado].severidad" />
        <code class="text-xs">{{ operacion.comando }}</code>
        <span v-if="describirParametros(operacion.parametros)" class="text-xs text-muted-color">{{ describirParametros(operacion.parametros) }}</span>
        <span class="ml-auto text-xs text-muted-color">
          {{ operacion.solicitadoPor ?? "—" }} · {{ fechaCorta(operacion.solicitadoEn) }}<template v-if="operacion.codigoSalida !== null"> · código {{ operacion.codigoSalida }}</template>
        </span>
      </div>
      <pre ref="caja" class="salida">{{ operacion.salida || (viva(operacion) ? "Esperando la salida…" : "(sin salida)") }}</pre>
    </div>
    <Skeleton v-else height="12rem" />
    <template #footer>
      <Button v-if="operacion && operacion.estado === 'en_cola' && puedeCancelar" label="Cancelar operación" severity="danger" text @click="cancelar" />
      <Button label="Copiar salida" severity="secondary" text :disabled="!operacion?.salida" @click="copiar" />
      <Button label="Cerrar" @click="cerrar" />
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from "vue";
import { cancelarOperacion, describirParametros, ESTADO, fetchOperacion, viva, type Operacion } from "@/core/consola/comandos";
import { fechaCorta } from "@/core/sistema/api";
import { notify } from "@/core/notify";

const props = defineProps<{ id: number | null; puedeCancelar?: boolean }>();
const emit = defineEmits<{ cerrar: []; cambio: [operacion: Operacion] }>();

const operacion = ref<Operacion | null>(null);
const caja = ref<HTMLElement | null>(null);
let timer: ReturnType<typeof setTimeout> | undefined;

async function cargar() {
  if (props.id === null) return;
  try {
    const anterior = operacion.value?.estado;
    operacion.value = await fetchOperacion(props.id);
    if (anterior && anterior !== operacion.value.estado) emit("cambio", operacion.value);
    await nextTick();
    caja.value?.scrollTo({ top: caja.value.scrollHeight });
    if (viva(operacion.value)) timer = setTimeout(() => void cargar(), 2000);
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  }
}

watch(
  () => props.id,
  (id) => {
    clearTimeout(timer);
    operacion.value = null;
    if (id !== null) void cargar();
  },
  { immediate: true },
);
onBeforeUnmount(() => clearTimeout(timer));

function cerrar() {
  clearTimeout(timer);
  emit("cerrar");
}

async function cancelar() {
  if (!operacion.value) return;
  try {
    operacion.value = { ...operacion.value, ...(await cancelarOperacion(operacion.value.id)) };
    emit("cambio", operacion.value);
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  }
}

async function copiar() {
  await navigator.clipboard?.writeText(operacion.value?.salida ?? "");
  notify.success("Salida copiada");
}
</script>

<style scoped>
.salida {
  margin: 0;
  max-height: 60vh;
  min-height: 8rem;
  overflow: auto;
  padding: 0.75rem;
  border-radius: 0.5rem;
  background: var(--p-content-hover-background);
  font-size: 0.75rem;
  line-height: 1.4;
  white-space: pre-wrap;
  word-break: break-word;
}
</style>
