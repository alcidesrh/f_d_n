<!--
  Biblioteca del manual: los videos, imágenes y documentos subidos, para
  elegir uno (`tipo` fija cuál) o administrarlos (sin `tipo`). Se suben
  varios a la vez, por partes y con su avance (`core/manual/api`). Un
  archivo que algún tutorial usa no se elimina: dice dónde está.
-->
<template>
  <Dialog
    v-model:visible="visible"
    modal
    :header="tipo ? `Elegir ${NOMBRES[tipo]}` : 'Biblioteca del manual'"
    class="w-[min(60rem,calc(100vw-1rem))]"
    @show="void store.cargarRecursos()"
  >
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-2">
        <IconField class="min-w-0 flex-1">
          <InputIcon><icon name="search" /></InputIcon>
          <InputText
            v-model="busqueda"
            placeholder="Buscar por nombre"
            aria-label="Buscar archivos"
            fluid
          />
        </IconField>
        <SelectButton
          v-if="!tipo"
          v-model="filtro"
          :options="FILTROS"
          option-label="etiqueta"
          option-value="valor"
          :allow-empty="false"
          size="small"
          aria-label="Tipo de archivo"
        />
        <Button label="Subir" size="small" @click="selector?.click()">
          <template #icon><icon name="upload" class="mr-1" /></template>
        </Button>
        <input
          ref="selector"
          type="file"
          class="hidden"
          multiple
          :accept="ACEPTA[tipo ?? 'todos']"
          @change="alElegir"
        />
      </div>
      <p class="text-xs text-muted-color">
        Videos MP4, MOV o WebM hasta 500 MB · imágenes JPG, PNG, GIF o WebP hasta 20 MB · PDF, Word,
        Excel, PowerPoint o texto hasta 50 MB.
      </p>

      <div v-for="s in subidas" :key="s.clave" class="flex items-center gap-3 text-sm">
        <icon name="upload-file-outline" class="text-primary" />
        <span class="min-w-0 flex-1 truncate">{{ s.nombre }}</span>
        <ProgressBar
          :value="Math.round(s.avance * 100)"
          class="w-32 shrink-0"
          style="height: 0.5rem"
          :show-value="false"
        />
        <span class="w-10 text-right tabular-nums">{{ Math.round(s.avance * 100) }}%</span>
      </div>

      <div v-if="lista.length" class="grilla">
        <div v-for="r in lista" :key="r.id" class="recurso">
          <button
            type="button"
            class="vista"
            :disabled="!tipo"
            :aria-label="tipo ? `Elegir ${r.nombre}` : r.nombre"
            @click="elegir(r)"
          >
            <img v-if="r.tipo === 'imagen'" :src="urlRecurso(r)" alt="" loading="lazy" />
            <icon
              v-else
              :name="
                r.tipo === 'video'
                  ? 'smart-display-outline'
                  : r.mime === 'application/pdf'
                    ? 'picture-as-pdf-outline'
                    : 'description-outline'
              "
              xl
              class="text-primary"
            />
          </button>
          <div class="min-w-0 px-2.5 pt-2">
            <p class="truncate text-sm font-medium" :title="r.nombre">{{ r.nombre }}</p>
            <p class="text-xs text-muted-color">{{ bytes(r.tamano) }} · {{ fecha(r.creadoEn) }}</p>
            <p class="truncate text-xs text-muted-color" :title="usos(r)">{{ usos(r) }}</p>
          </div>
          <div class="flex items-center justify-end gap-1 p-1.5">
            <a
              :href="urlRecurso(r)"
              target="_blank"
              rel="noopener"
              class="tap-target accion"
              :aria-label="`Abrir ${r.nombre}`"
              v-tooltip.top="'Abrir'"
            >
              <icon name="open-in-new" />
            </a>
            <Button
              v-if="!r.usos?.length"
              text
              rounded
              severity="danger"
              size="small"
              :aria-label="`Eliminar ${r.nombre}`"
              v-tooltip.top="'Eliminar'"
              @click="confirmarEliminar(r)"
            >
              <template #icon><icon name="delete-outline" /></template>
            </Button>
            <Button v-if="tipo" label="Elegir" size="small" @click="elegir(r)" />
          </div>
        </div>
      </div>
      <p v-else class="py-10 text-center text-muted-color">
        {{
          store.recursos.length
            ? 'Nada coincide.'
            : 'La biblioteca está vacía: suba el primer archivo.'
        }}
      </p>
    </div>
  </Dialog>
</template>

<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm'
import { computed, ref } from 'vue'
import { normalizar } from '@/core/ayuda/reglas'
import { urlRecurso } from '@/core/manual/api'
import type { Recurso, TipoRecurso } from '@/core/manual/tipos'
import { notify } from '@/core/notify'
import { bytes } from '@/core/sistema/api'
import { useManualEditorStore } from './store'

const props = defineProps<{ tipo?: TipoRecurso | null }>()
const visible = defineModel<boolean>('visible', { required: true })
const emit = defineEmits<{ elegir: [recurso: Recurso] }>()

const store = useManualEditorStore()
const confirm = useConfirm()

const NOMBRES: Record<TipoRecurso, string> = {
  imagen: 'una imagen',
  video: 'un video',
  documento: 'un documento',
}
const ACEPTA: Record<TipoRecurso | 'todos', string> = {
  imagen: 'image/jpeg,image/png,image/gif,image/webp',
  video: 'video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm',
  documento: '.pdf,.docx,.xlsx,.pptx,.txt,.csv',
  todos:
    'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm,.pdf,.docx,.xlsx,.pptx,.txt,.csv',
}
const FILTROS: { etiqueta: string; valor: TipoRecurso | 'todos' }[] = [
  { etiqueta: 'Todos', valor: 'todos' },
  { etiqueta: 'Videos', valor: 'video' },
  { etiqueta: 'Imágenes', valor: 'imagen' },
  { etiqueta: 'Documentos', valor: 'documento' },
]

const busqueda = ref('')
const filtro = ref<TipoRecurso | 'todos'>('todos')
const selector = ref<HTMLInputElement | null>(null)
const subidas = ref<{ clave: number; nombre: string; avance: number }[]>([])
let clave = 0

const lista = computed(() => {
  const tipo = props.tipo ?? (filtro.value === 'todos' ? null : filtro.value)
  const palabras = normalizar(busqueda.value).split(/\s+/).filter(Boolean)
  return store.recursos.filter(
    (r) => (!tipo || r.tipo === tipo) && palabras.every((p) => normalizar(r.nombre).includes(p)),
  )
})

const FECHA = new Intl.DateTimeFormat('es-GT', { dateStyle: 'medium' })
const fecha = (iso: string) => FECHA.format(new Date(iso))
const usos = (r: Recurso) =>
  r.usos?.length ? `En: ${r.usos.map((u) => u.titulo).join(', ')}` : 'Sin usar'

function elegir(r: Recurso) {
  if (!props.tipo) return
  emit('elegir', r)
  visible.value = false
}

/** Sube los elegidos uno tras otro; al elegir, si se subió uno solo del tipo pedido, queda elegido. */
async function alElegir(evento: Event) {
  const input = evento.target as HTMLInputElement
  const archivos = [...(input.files ?? [])]
  input.value = ''
  const subidos: Recurso[] = []
  for (const archivo of archivos) {
    const s = { clave: ++clave, nombre: archivo.name, avance: 0 }
    subidas.value = [...subidas.value, s]
    const r = await store.subir(archivo, (f) => {
      subidas.value = subidas.value.map((x) => (x.clave === s.clave ? { ...x, avance: f } : x))
    })
    subidas.value = subidas.value.filter((x) => x.clave !== s.clave)
    if (r) subidos.push(r)
  }
  if (!props.tipo || !subidos.length) return
  const delTipo = subidos.filter((r) => r.tipo === props.tipo)
  if (delTipo.length < subidos.length)
    notify.warning(`Algún archivo no es ${NOMBRES[props.tipo]}: quedó en la biblioteca.`)
  if (archivos.length === 1 && delTipo.length === 1) elegir(delTipo[0]!)
}

function confirmarEliminar(r: Recurso) {
  confirm.require({
    header: 'Eliminar archivo',
    message: `¿Eliminar «${r.nombre}» de la biblioteca? No se puede deshacer.`,
    acceptLabel: 'Eliminar',
    rejectLabel: 'Cancelar',
    acceptProps: { severity: 'danger' },
    accept: () => void store.eliminarRecurso(r.id),
  })
}
</script>

<style scoped>
.grilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 13rem), 1fr));
  gap: 0.75rem;
  max-height: min(60dvh, 36rem);
  overflow-y: auto;
}
.recurso {
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow: hidden;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: var(--p-content-background);
}
.vista {
  display: grid;
  place-items: center;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: var(--p-content-hover-background);
}
.vista:not(:disabled):hover {
  outline: 2px solid var(--p-primary-color);
  outline-offset: -2px;
}
.vista img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.accion {
  display: grid;
  place-items: center;
  border-radius: 999px;
  color: var(--p-text-muted-color);
}
.accion:hover {
  background: var(--p-content-hover-background);
}
</style>
