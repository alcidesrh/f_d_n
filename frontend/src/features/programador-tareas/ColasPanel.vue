<!--
  Las colas de Messenger (ADR-044, ADR-081): cuántos mensajes esperan en cada
  una y los que agotaron sus reintentos (`failed`), con su error, para
  reintentarlos (vuelven a su cola) o descartarlos.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <div class="colas">
      <div v-for="c in colas" :key="c.cola" class="superficie flex flex-col gap-1">
        <span class="text-xs font-semibold uppercase tracking-wide text-muted-color">{{ NOMBRE_COLA[c.cola] ?? c.cola }}</span>
        <span class="text-2xl font-semibold tabular-nums">{{ c.esperando }}</span>
        <span class="text-xs text-muted-color">
          esperando<template v-if="c.enProceso"> · {{ c.enProceso }} en proceso</template><template v-if="c.masVieja"> · la más vieja {{ fechaCorta(c.masVieja) }}</template>
        </span>
      </div>
    </div>

    <section class="superficie flex flex-col gap-2" aria-labelledby="fallidos">
      <div class="flex flex-wrap items-center gap-2">
        <h2 id="fallidos" class="m-0 text-base font-semibold">Fallidos</h2>
        <span class="text-sm text-muted-color">Correos, avisos push, reportes y despliegues de esquemas que agotaron sus reintentos. Las tareas del programador no llegan aquí: su fallo queda en su historial.</span>
        <div class="ml-auto flex gap-1">
          <Button label="Reintentar todos" size="small" severity="secondary" outlined :disabled="!fallidos.length || ocupado" @click="todos('reintentar')" />
          <Button label="Descartar todos" size="small" severity="danger" text :disabled="!fallidos.length || ocupado" @click="todos('descartar')" />
          <Button severity="secondary" text size="small" aria-label="Actualizar" :loading="cargando" @click="cargar">
            <template #icon><icon name="refresh" /></template>
          </Button>
        </div>
      </div>
      <p v-if="!fallidos.length" class="m-0 text-sm text-muted-color">No hay mensajes fallidos.</p>
      <ul v-else class="m-0 flex list-none flex-col p-0">
        <li v-for="f in fallidos" :key="f.id" class="fallido">
          <div class="min-w-0 flex-1">
            <span class="block text-sm font-medium">#{{ f.id }} · {{ f.mensaje }}</span>
            <span class="block text-xs text-muted-color">{{ f.clase }} · cola {{ f.colaOriginal ?? "—" }} · {{ f.reintentos }} reintento{{ f.reintentos === 1 ? "" : "s" }} · {{ fechaCorta(f.fallo) }}</span>
            <span v-if="f.error" class="block break-words text-xs text-red-600">{{ f.claseError ? `${f.claseError.split("\\").pop()}: ` : "" }}{{ f.error }}</span>
          </div>
          <Button label="Reintentar" size="small" text :disabled="ocupado" @click="uno(f, true)" />
          <Button label="Descartar" size="small" text severity="danger" :disabled="ocupado" @click="uno(f, false)" />
        </li>
      </ul>
    </section>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useConfirm } from "primevue/useconfirm";
import { notify } from "@/core/notify";
import { descartarFallido, fetchColas, reintentarFallido, todosLosFallidos, type Cola, type Fallido } from "@/core/programador/tareas";
import { fechaCorta } from "@/core/sistema/api";

const emit = defineEmits<{ cambio: [] }>();
const confirm = useConfirm();
const colas = ref<Cola[]>([]);
const fallidos = ref<Fallido[]>([]);
const cargando = ref(false);
const ocupado = ref(false);

const NOMBRE_COLA: Record<string, string> = {
  default: "async (correos y push)",
  tareas: "tareas",
  pesadas: "pesadas",
  failed: "fallidos",
};

async function cargar() {
  cargando.value = true;
  try {
    ({ colas: colas.value, fallidos: fallidos.value } = await fetchColas());
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    cargando.value = false;
  }
}

async function uno(f: Fallido, reintentar: boolean) {
  ocupado.value = true;
  try {
    await (reintentar ? reintentarFallido(f.id) : descartarFallido(f.id));
    notify.success(reintentar ? `«${f.mensaje}» volvió a su cola.` : `«${f.mensaje}» descartado.`);
    await cargar();
    emit("cambio");
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    ocupado.value = false;
  }
}

function todos(accion: "reintentar" | "descartar") {
  confirm.require({
    header: accion === "reintentar" ? "Reintentar todos" : "Descartar todos",
    message: accion === "reintentar" ? `Los ${fallidos.value.length} mensajes vuelven a su cola.` : `Se borran los ${fallidos.value.length} mensajes sin enviarlos. No se puede deshacer.`,
    acceptLabel: accion === "reintentar" ? "Reintentar" : "Descartar",
    rejectLabel: "Cancelar",
    accept: async () => {
      ocupado.value = true;
      try {
        const { procesados } = await todosLosFallidos(accion);
        notify.success(`${procesados} mensaje${procesados === 1 ? "" : "s"} ${accion === "reintentar" ? "reintentado" : "descartado"}${procesados === 1 ? "" : "s"}.`);
        await cargar();
        emit("cambio");
      } catch (e) {
        notify.error(e instanceof Error ? e.message : String(e));
      } finally {
        ocupado.value = false;
      }
    },
  });
}

onMounted(cargar);
defineExpose({ cargar });
</script>

<style scoped>
.colas {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}
@container (min-width: 48rem) {
  .colas {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }
}
.fallido {
  display: flex;
  align-items: flex-start;
  gap: 0.25rem;
  padding: 0.5rem 0;
  border-top: 1px solid var(--p-content-border-color);
}
.fallido:first-child {
  border-top: 0;
}
</style>
