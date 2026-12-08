<!--
  Los cambios de aquí que esperan ir al legado (`sync_cambio`, ADR-042). El
  ciclo los reintenta hasta `maxIntentos`; aquí se pueden reintentar (vuelven
  a cero) o descartar (se dan por procesados sin llevarlos: el legado no los recibe).
-->
<template>
  <div class="flex flex-col gap-3">
    <div class="flex flex-wrap items-center gap-3">
      <label class="flex items-center gap-2 text-sm"><ToggleSwitch v-model="conError" @update:model-value="cargar" /> Solo los que tienen error</label>
      <span class="text-sm text-muted-color">{{ pendientes.length }} mostrados<template v-if="seleccion.length"> · {{ seleccion.length }} elegidos</template></span>
      <div class="ml-auto flex flex-wrap gap-1">
        <Button label="Reintentar elegidos" size="small" severity="secondary" outlined :disabled="!seleccion.length || ocupado" @click="reintentar(ids())" />
        <Button label="Reintentar todos" size="small" severity="secondary" text :disabled="!pendientes.length || ocupado" @click="reintentar(null)" />
        <Button label="Descartar elegidos" size="small" severity="danger" text :disabled="!seleccion.length || ocupado" @click="descartar" />
        <Button severity="secondary" text size="small" aria-label="Actualizar" :loading="cargando" @click="cargar">
          <template #icon><icon name="refresh" /></template>
        </Button>
      </div>
    </div>

    <DataTable v-model:selection="seleccion" :value="pendientes" data-key="id" size="small" scrollable scroll-height="60vh" :loading="cargando" class="text-sm">
      <template #empty>No hay cambios esperando.</template>
      <Column selection-mode="multiple" header-style="width: 3rem" />
      <Column field="id" header="#" />
      <Column header="Qué">
        <template #body="{ data }">{{ data.entidad }} {{ data.registroId }}</template>
      </Column>
      <Column header="Desde">
        <template #body="{ data }">{{ fechaCorta(data.creadoEn) }}</template>
      </Column>
      <Column header="Intentos">
        <template #body="{ data }">
          {{ data.intentos }}/{{ maxIntentos }} <Tag v-if="data.agotado" value="agotado" severity="danger" class="!text-xs" />
        </template>
      </Column>
      <Column header="Error" style="min-width: 16rem">
        <template #body="{ data }"><span class="break-words text-xs text-red-600">{{ data.error ?? "" }}</span></template>
      </Column>
    </DataTable>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useConfirm } from "primevue/useconfirm";
import { notify } from "@/core/notify";
import { descartarPendientes, fetchPendientes, reintentarPendientes, type CambioPendiente } from "@/core/sincronizacion/administracion";
import { fechaCorta } from "@/core/sistema/api";

defineProps<{ maxIntentos: number }>();
const emit = defineEmits<{ cambio: [] }>();

const confirm = useConfirm();
const pendientes = ref<CambioPendiente[]>([]);
const seleccion = ref<CambioPendiente[]>([]);
const conError = ref(false);
const cargando = ref(false);
const ocupado = ref(false);

const ids = () => seleccion.value.map((p) => p.id);

async function cargar() {
  cargando.value = true;
  try {
    pendientes.value = (await fetchPendientes(conError.value)).pendientes;
    seleccion.value = [];
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    cargando.value = false;
  }
}

async function reintentar(lista: number[] | null) {
  ocupado.value = true;
  try {
    const { reintentados } = await reintentarPendientes(lista);
    notify.success(`${reintentados} cambio${reintentados === 1 ? "" : "s"} con los intentos en cero: el próximo ciclo los lleva.`);
    await cargar();
    emit("cambio");
  } catch (e) {
    notify.error(e instanceof Error ? e.message : String(e));
  } finally {
    ocupado.value = false;
  }
}

function descartar() {
  confirm.require({
    header: "Descartar cambios",
    message: `Los ${seleccion.value.length} cambios se dan por procesados sin llevarlos: el legado no los recibe. Úselo solo con un registro que ya no existe o que se corrigió a mano. ¿Descartar?`,
    acceptLabel: "Descartar",
    rejectLabel: "Cancelar",
    acceptProps: { severity: "danger" },
    accept: async () => {
      ocupado.value = true;
      try {
        const { descartados } = await descartarPendientes(ids());
        notify.success(`${descartados} descartado${descartados === 1 ? "" : "s"}.`);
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
</script>
