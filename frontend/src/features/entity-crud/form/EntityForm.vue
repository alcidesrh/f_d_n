<template>
  <div class="relative @container">
    <!-- Contenedor de consultas: las filas del formulario pasan a dos columnas
         según el ancho de esta tarjeta (formSchema), no del viewport. Este
         comentario va dentro del div: fuera sería una raíz de fragmento, que
         rompe el <transition mode="out-in"> de App.vue. -->
    <div v-if="loading" class="flex flex-col gap-4">
      <Skeleton v-for="i in 6" :key="i" height="3.5rem" />
    </div>

    <Message v-else-if="error && schema.length === 0" severity="error" :closable="false">{{ error }}</Message>

    <template v-else-if="schema.length > 0">
      <Message v-if="error" severity="error" :closable="false" class="mb-4">{{ error }}</Message>
      <Message v-if="desactualizado" severity="info" :closable="false" class="mb-4">
        <div class="flex flex-wrap items-center gap-2">
          <span class="min-w-0 flex-1"> La configuración de este formulario cambió. Recárgalo para verla; lo que no hayas guardado se pierde. </span>
          <Button label="Recargar" size="small" :disabled="submitting" @click="reset" />
        </div>
      </Message>
      <!-- Con secciones extra (p. ej. el croquis del bus): una pestaña por sección.
           Las pestañas no son lazy: todo queda montado y se guarda junto. -->
      <Tabs v-if="extensions.length" v-model:value="tab" class="entity-form-tabs">
        <TabList>
          <Tab :value="DATOS">
            <span class="flex items-center gap-2"><icon name="dynamic-form-outline" /> Datos</span>
          </Tab>
          <Tab v-for="extension in extensions" :key="extension.key" :value="extension.key">
            <span class="flex items-center gap-2">
              <icon v-if="extension.icon" :name="extension.icon" />
              {{ extension.title }}
            </span>
          </Tab>
        </TabList>
        <TabPanels class="px-0! pb-0!">
          <TabPanel :value="DATOS">
            <FormKit :id="formId" type="form" :disabled="submitting" :actions="false" @submit="onSubmit" @submit-invalid="alFallarValidacion">
              <Fluid>
                <FormKitSchema :schema="schema" />
              </Fluid>
            </FormKit>
          </TabPanel>
          <TabPanel v-for="extension in extensions" :key="extension.key" :value="extension.key">
            <FormExtensionScope :extension-key="extension.key">
              <component :is="extension.component" :entity="entity" :id="id ?? null" />
            </FormExtensionScope>
          </TabPanel>
        </TabPanels>
      </Tabs>
      <FormKit v-else :id="formId" type="form" :disabled="submitting" :actions="false" @submit="onSubmit" @submit-invalid="alFallarValidacion">
        <Fluid>
          <FormKitSchema :schema="schema" />
        </Fluid>
      </FormKit>
      <!-- Pie pegado abajo: todas las acciones a la vista. Al angostarse, la fila baja a dos o tres líneas; el margen de la derecha deja libre el botón del chat del teléfono. -->
      <footer class="sticky bottom-0 z-10 mt-6 flex flex-wrap items-center justify-end gap-2 border-t border-surface-200 bg-surface-0 py-3 pr-16 sm:pr-0">
        <Button v-if="mode === 'update'" label="Eliminar" severity="danger" text class="mr-auto" :disabled="enviando" @click="askDelete" />
        <Button :label="mode === 'create' ? 'Limpiar' : 'Restablecer'" severity="secondary" text :disabled="enviando" @click="reset" />
        <Button label="Cancelar y listar" severity="secondary" text :disabled="enviando" @click="emit('cancel')" />
        <Button v-if="mode === 'create'" label="Guardar y añadir otro" severity="secondary" outlined :loading="enviando && siguiente === 'nuevo'" :disabled="enviando" @click="guardar('nuevo')" />
        <Button label="Guardar y listar" severity="secondary" outlined :loading="enviando && siguiente === 'listar'" :disabled="enviando" @click="guardar('listar')" />
        <Button label="Guardar" class="w-full sm:w-auto" :loading="enviando && siguiente === 'quedarse'" :disabled="enviando" @click="guardar('quedarse')" />
      </footer>
    </template>

    <Message v-else severity="warn" :closable="false">Sin campos serializables para {{ entity }}</Message>
  </div>
</template>

<script setup lang="ts">
/**
 * Formulario genérico de una entidad (alta sin `id`, edición con `id`). Emite
 * los resultados; la navegación la decide quien lo usa (`FormPage`).
 */
import { computed, defineAsyncComponent, provide, ref, useId } from "vue";
import { submitForm } from "@formkit/core";
import { useConfirm } from "primevue/useconfirm";
import { createEntityFormExtensionHost, ENTITY_FORM_EXTENSION, EntityFormExtensionError } from "@/core/entities/formExtension";
import { notify } from "@/core/notify";
import FormExtensionScope from "./FormExtensionScope";
import { entityFormExtensions } from "./formExtensions";
import { useEntityForm, type DespuesDeGuardar } from "./useEntityForm";

const props = defineProps<{ entity: string; id?: string | number | null; valores?: Record<string, unknown> }>();

const emit = defineEmits<{
  submitted: [item: Record<string, unknown>, despues: DespuesDeGuardar];
  deleted: [];
  cancel: [];
  error: [message: string];
}>();

const { schema, loading, submitting, error, desactualizado, mode, submit, remove, reset } = useEntityForm(() => props.entity, { id: () => props.id, valores: () => props.valores });

const formId = `entity-form-${useId()}`;
const confirm = useConfirm();
const message = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

// Secciones extra de la entidad (p. ej. el croquis del bus), guardadas con el formulario.
const extensionHost = createEntityFormExtensionHost();
const savingExtensions = ref(false);
const enviando = computed(() => submitting.value || savingExtensions.value);
/** Lo que pidió el botón del pie; se lee al volver del guardado. */
const siguiente = ref<DespuesDeGuardar>("quedarse");
const DATOS = "datos";
/** Pestaña visible: los datos de la entidad o la clave de una sección extra. */
const tab = ref<string>(DATOS);
provide(ENTITY_FORM_EXTENSION, extensionHost);
const extensions = computed(() =>
  (entityFormExtensions[props.entity] ?? []).map((extension) => ({
    ...extension,
    component: defineAsyncComponent(extension.component),
  })),
);

/** Guarda con el destino que pidió el botón (`quedarse`, `listar` o `nuevo`). */
function guardar(despues: DespuesDeGuardar) {
  siguiente.value = despues;
  submitForm(formId);
}

/** Un guardado fallido no cuenta: un Enter después no debe llevar a otra pantalla. */
function alFallarValidacion() {
  tab.value = DATOS;
  siguiente.value = "quedarse";
}

async function onSubmit(data: Record<string, unknown>) {
  const despues = siguiente.value;
  siguiente.value = "quedarse";
  const blocked = extensionHost.validate();
  if (blocked) {
    if (blocked.key) tab.value = blocked.key;
    notify.error(blocked.message);
    emit("error", blocked.message);
    return;
  }
  let item: Record<string, unknown>;
  try {
    item = await submit(data);
  } catch (cause) {
    emit("error", message(cause));
    return;
  }
  savingExtensions.value = true;
  try {
    await extensionHost.afterSave(item);
  } catch (cause) {
    if (cause instanceof EntityFormExtensionError && cause.key) tab.value = cause.key;
    notify.error(message(cause));
    emit("error", message(cause));
    // Al crear, el registro ya existe: se pasa igual a su edición y no se sale de la pantalla.
    if (mode.value === "create") emit("submitted", item, "quedarse");
    return;
  } finally {
    savingExtensions.value = false;
  }
  emit("submitted", item, despues);
}

function askDelete() {
  confirm.require({
    header: "Eliminar registro",
    message: `¿Eliminar este registro de ${props.entity}? No se puede deshacer.`,
    acceptProps: { label: "Eliminar", severity: "danger" },
    rejectProps: { label: "Cancelar", severity: "secondary", outlined: true },
    accept: async () => {
      try {
        await remove();
        emit("deleted");
      } catch (cause) {
        emit("error", message(cause));
      }
    },
  });
}
</script>
