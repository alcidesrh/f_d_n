<!--
  Edición de una entrada del manual: título, resumen e ícono; en un
  tutorial, además, su contenido (`BloquesEditor`) con la vista previa tal
  como se leerá. «Guardar» guarda todo junto; «Publicar» (guarda antes lo
  pendiente) la deja a la vista con los temas que la contienen y, si es un
  tema, con todo lo que tiene dentro; «Pasar a borrador» la oculta. `sucio`
  avisa a la página si hay cambios sin guardar.
-->
<template>
  <div class="flex flex-col gap-4">
    <header class="flex flex-wrap items-center gap-2">
      <!-- En angosto, el título ocupa su línea y las acciones van debajo, a la derecha. -->
      <span class="flex min-w-0 grow basis-full items-center gap-2 @2xl:basis-0">
        <icon
          :name="iconoDe({ icono: borrador.icono, tipo: entrada.tipo })"
          lg
          class="shrink-0 text-primary"
        />
        <span class="min-w-0 truncate text-lg font-semibold">{{
          borrador.titulo || 'Sin título'
        }}</span>
        <Tag
          :value="entrada.tipo === 'tema' ? 'Tema' : 'Tutorial'"
          severity="secondary"
          class="shrink-0"
        />
        <Tag
          :value="borrador.visible ? 'Publicado' : 'Borrador'"
          :severity="borrador.visible ? 'success' : 'warn'"
          class="shrink-0"
        />
      </span>
      <RouterLink
        :to="{ name: 'manual', params: { id: entrada.id } }"
        class="p-button p-button-sm p-button-text ml-auto"
        target="_blank"
      >
        <icon name="visibility-outline" class="mr-1" />Ver
      </RouterLink>
      <Button label="Eliminar" text severity="danger" size="small" @click="confirmarEliminar">
        <template #icon><icon name="delete-outline" class="mr-1" /></template>
      </Button>
      <Button
        label="Guardar"
        size="small"
        :severity="borrador.visible ? undefined : 'secondary'"
        :outlined="!borrador.visible"
        :disabled="!sucio"
        :loading="guardando"
        @click="guardar()"
      >
        <template #icon><icon name="save-outline" class="mr-1" /></template>
      </Button>
      <Button
        v-if="!borrador.visible"
        label="Publicar"
        severity="success"
        size="small"
        :loading="publicando"
        @click="publicar(true)"
      >
        <template #icon><icon name="publish" class="mr-1" /></template>
      </Button>
    </header>

    <div class="campos">
      <label class="campo-etiqueta" for="manual-titulo">Título</label>
      <InputText id="manual-titulo" v-model="borrador.titulo" maxlength="120" fluid />

      <label class="campo-etiqueta" for="manual-resumen">Resumen</label>
      <Textarea
        id="manual-resumen"
        v-model="borrador.resumen"
        auto-resize
        rows="2"
        maxlength="300"
        placeholder="Qué se aprende aquí, en una o dos líneas: se ve en el índice."
        fluid
      />

      <span class="campo-etiqueta">Ícono</span>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          :label="borrador.icono ? 'Cambiar' : 'Elegir'"
          severity="secondary"
          outlined
          size="small"
          @click="iconos?.toggle($event)"
        >
          <template #icon>
            <icon :name="iconoDe({ icono: borrador.icono, tipo: entrada.tipo })" class="mr-1" />
          </template>
        </Button>
        <Button
          v-if="borrador.icono"
          label="Usar el del tipo"
          text
          size="small"
          @click="borrador.icono = null"
        />
        <Popover ref="iconos">
          <div class="w-[min(26rem,calc(100vw-2rem))]">
            <IconPicker v-model="borrador.icono" height="18rem" @select="iconos?.hide()" />
          </div>
        </Popover>
      </div>

      <span class="campo-etiqueta">Estado</span>
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <span v-if="!borrador.visible">
          <strong>Borrador:</strong> solo lo ven quienes editan el manual.
          {{
            entrada.tipo === 'tema'
              ? '«Publicar» lo muestra a todos con todo lo que tiene dentro.'
              : '«Publicar» lo muestra a todos (y publica los temas que lo contienen).'
          }}
        </span>
        <template v-else>
          <span v-if="ocultoPor" class="text-amber-700">
            <strong>Publicado, pero no se ve:</strong> «{{ ocultoPor.titulo }}», que lo contiene,
            está en borrador.
          </span>
          <span v-else><strong>Publicado:</strong> lo ve todo el que entra al manual.</span>
          <Button
            label="Pasar a borrador"
            text
            size="small"
            severity="secondary"
            :loading="publicando"
            @click="publicar(false)"
          />
        </template>
      </div>
    </div>

    <template v-if="entrada.tipo === 'tutorial'">
      <div class="flex items-center justify-between gap-2 border-t border-surface-200 pt-3">
        <h3 class="font-semibold">Contenido</h3>
        <SelectButton
          v-model="vista"
          :options="VISTAS"
          option-label="etiqueta"
          option-value="valor"
          :allow-empty="false"
          size="small"
          aria-label="Vista"
        />
      </div>
      <BloquesEditor
        v-if="vista === 'editar'"
        v-model:bloques="borrador.bloques"
        v-model:recursos="borrador.recursos"
      />
      <div v-else class="vista-previa @container">
        <ManualBloques
          v-if="borrador.bloques.length"
          :bloques="borrador.bloques"
          :recursos="borrador.recursos"
        />
        <p v-else class="py-6 text-center text-muted-color">Sin contenido todavía.</p>
      </div>
    </template>
    <p v-else class="text-sm text-muted-color">
      Un tema agrupa subtemas y tutoriales. Para llenarlo, elíjalo en el índice y use «Tema» o
      «Tutorial», o arrastre dentro las entradas que ya existen.
    </p>

    <p class="text-xs text-muted-color">
      Actualizado el {{ fecha(entrada.actualizadoEn)
      }}<template v-if="entrada.actualizadoPor"> por {{ entrada.actualizadoPor }}</template
      >.
    </p>
  </div>
</template>

<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm'
import { computed, reactive, ref } from 'vue'
import { ancestros, iconoDe, recorrer } from '@/core/manual/reglas'
import type { Bloque, EntradaDetalle, Recurso } from '@/core/manual/tipos'
import { notify } from '@/core/notify'
import BloquesEditor from './BloquesEditor.vue'
import ManualBloques from './ManualBloques.vue'
import { useManualEditorStore } from './store'

const props = defineProps<{ entrada: EntradaDetalle }>()
const emit = defineEmits<{ guardada: [entrada: EntradaDetalle]; eliminada: [] }>()

const store = useManualEditorStore()
const confirm = useConfirm()

const VISTAS = [
  { etiqueta: 'Editar', valor: 'editar' },
  { etiqueta: 'Vista previa', valor: 'previa' },
]
const vista = ref<'editar' | 'previa'>('editar')
const iconos = ref<{ toggle: (e: Event) => void; hide: () => void } | null>(null)

interface Borrador {
  titulo: string
  icono: string | null
  resumen: string
  visible: boolean
  bloques: Bloque[]
  recursos: Record<string, Recurso>
}

const desde = (e: EntradaDetalle): Borrador => ({
  titulo: e.titulo,
  icono: e.icono,
  resumen: e.resumen ?? '',
  visible: e.visible,
  bloques: e.bloques,
  recursos: e.recursos,
})
/** Lo que se edita en el formulario (publicar va aparte). */
const comparable = (b: Borrador) =>
  JSON.stringify([b.titulo.trim(), b.icono, b.resumen.trim(), b.bloques])

const borrador = reactive<Borrador>(desde(props.entrada))
const original = ref(comparable(desde(props.entrada)))
const sucio = computed(() => comparable(borrador) !== original.value)
const guardando = ref(false)
const publicando = ref(false)

/** Publicada, pero con un tema que la contiene en borrador: no se ve. */
const ocultoPor = computed(() =>
  borrador.visible
    ? (ancestros(store.entradas, props.entrada.id).find((e) => !e.visible) ?? null)
    : null,
)

const FECHA = new Intl.DateTimeFormat('es-GT', { dateStyle: 'long', timeStyle: 'short' })
const fecha = (iso: string) => FECHA.format(new Date(iso))

function aplicar(e: EntradaDetalle) {
  Object.assign(borrador, desde(e))
  original.value = comparable(desde(e))
  emit('guardada', e)
}

/** `true` si se guardó (un error ya se avisó). */
async function guardar(avisar = true): Promise<boolean> {
  guardando.value = true
  try {
    const r = await store.guardar(props.entrada.id, {
      titulo: borrador.titulo,
      icono: borrador.icono,
      resumen: borrador.resumen.trim() || null,
      ...(props.entrada.tipo === 'tutorial' ? { bloques: borrador.bloques } : {}),
    })
    if (!r) return false
    aplicar(r)
    if (avisar) notify.success('Guardado.')
    return true
  } finally {
    guardando.value = false
  }
}

/** Publicar o pasar a borrador; lo que no se guardó se guarda antes. */
async function publicar(visible: boolean) {
  publicando.value = true
  try {
    if (sucio.value && !(await guardar(false))) return
    const r = await store.publicar(props.entrada.id, visible)
    if (!r) return
    aplicar(r.entrada)
    const otras = r.publicadas - 1
    notify.success(
      !visible
        ? 'Pasó a borrador: ya no lo ven quienes leen el manual.'
        : otras > 0
          ? `Publicado, junto con ${otras === 1 ? 'otra entrada' : `otras ${otras} entradas`} (lo que contiene o los temas que lo contienen).`
          : 'Publicado.',
    )
  } finally {
    publicando.value = false
  }
}

function confirmarEliminar() {
  const nodo = recorrer(store.arbol).find((n) => n.entrada.id === props.entrada.id)
  const dentro = nodo ? recorrer(nodo.hijos).length : 0
  confirm.require({
    header: props.entrada.tipo === 'tema' ? 'Eliminar tema' : 'Eliminar tutorial',
    message: dentro
      ? `¿Eliminar «${props.entrada.titulo}» y las ${dentro} entradas que tiene dentro? No se puede deshacer. Los archivos quedan en la biblioteca.`
      : `¿Eliminar «${props.entrada.titulo}»? No se puede deshacer. Los archivos quedan en la biblioteca.`,
    acceptLabel: 'Eliminar',
    rejectLabel: 'Cancelar',
    acceptProps: { severity: 'danger' },
    accept: async () => {
      if (await store.eliminar(props.entrada.id)) emit('eliminada')
    },
  })
}

defineExpose({ sucio })
</script>

<style scoped>
.campos {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.4rem 1rem;
  align-items: center;
}
@container (min-width: 36rem) {
  .campos {
    grid-template-columns: 7rem minmax(0, 1fr);
  }
}
.campo-etiqueta {
  font-size: 0.875rem;
  font-weight: 500;
}
.vista-previa {
  padding: 1rem;
  border: 1px dashed var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
}
</style>
