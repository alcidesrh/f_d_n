<!--
  Edición del manual de uso (ADR-083), `/manual/editar/:id?`, con
  `manual.editar`. A un lado el índice (`OutlineTree`: arrastrar ordena y
  anida, las flechas cambian el nivel; un tutorial no admite nada dentro y
  nada se quita arrastrando) con «Tema» y «Tutorial» para crear; al otro, la
  entrada elegida (`EntradaEditor`). La biblioteca de archivos se administra
  desde la barra. Salir o cambiar de entrada con cambios sin guardar pide
  confirmación.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <Toolbar>
      <template #start>
        <PageHead title="" />
      </template>
      <template #end>
        <div class="flex flex-wrap items-center gap-2">
          <Button
            label="Biblioteca"
            severity="secondary"
            outlined
            size="small"
            @click="biblioteca = true"
          >
            <template #icon><icon name="perm-media-outline" class="mr-1" /></template>
          </Button>
          <RouterLink
            :to="{ name: 'manual', params: { id: id ?? undefined } }"
            class="p-button p-button-sm p-button-text"
          >
            <icon name="menu-book-outline" class="mr-1" />Ver el manual
          </RouterLink>
        </div>
      </template>
    </Toolbar>

    <Message v-if="store.error" severity="error" :closable="false">{{ store.error }}</Message>

    <div class="editor px-2">
      <section class="panel" aria-label="Índice del manual">
        <header class="flex flex-wrap items-center gap-2">
          <h2 class="flex-1 font-semibold">Índice</h2>
          <Button label="Tema" size="small" severity="secondary" outlined @click="nueva('tema')">
            <template #icon><icon name="create-new-folder-outline" class="mr-1" /></template>
          </Button>
          <Button label="Tutorial" size="small" @click="nueva('tutorial')">
            <template #icon><icon name="note-add-outline" class="mr-1" /></template>
          </Button>
        </header>
        <p class="text-xs text-muted-color">
          Arrastre por el tirador para ordenar o meter una entrada en un tema; las flechas cambian
          el nivel. Un tutorial no lleva nada dentro.
        </p>
        <Skeleton v-if="store.cargando && !store.entradas.length" height="10rem" />
        <div v-else class="arbol">
          <OutlineTree
            :rows="filasArbol"
            :removable="false"
            :is-leaf="esTutorial"
            empty-text="Cree el primer tema o tutorial."
            @update:rows="store.ordenar"
          >
            <template #row="{ id: fila }">
              <icon
                :name="iconoDe(porId.get(fila) ?? { icono: null, tipo: 'tema' })"
                class="text-primary"
              />
              <button
                type="button"
                class="outline-text fila"
                :class="{ 'fila--actual': fila === id }"
                @click="seleccionar(fila)"
              >
                <span class="outline-label">{{ porId.get(fila)?.titulo }}</span>
                <span class="outline-sub">
                  {{ porId.get(fila)?.tipo === 'tema' ? 'Tema' : 'Tutorial'
                  }}{{ porId.get(fila)?.visible ? '' : ' · Borrador' }}
                </span>
              </button>
            </template>
          </OutlineTree>
        </div>
      </section>

      <section class="panel @container" aria-label="Entrada elegida">
        <Skeleton v-if="cargandoEntrada" height="20rem" />
        <Message v-else-if="errorEntrada" severity="warn" :closable="false">{{
          errorEntrada
        }}</Message>
        <EntradaEditor
          v-else-if="detalle"
          :key="detalle.id"
          ref="editor"
          :entrada="detalle"
          @guardada="detalle = $event"
          @eliminada="alEliminar"
        />
        <div v-else class="flex flex-col items-center gap-2 py-16 text-center text-muted-color">
          <icon name="menu-book-outline" xl />
          <p>Elija una entrada del índice para editarla, o cree un tema o un tutorial.</p>
        </div>
      </section>
    </div>

    <Dialog
      v-model:visible="creando.visible"
      modal
      :header="creando.tipo === 'tema' ? 'Nuevo tema' : 'Nuevo tutorial'"
      class="w-[min(28rem,calc(100vw-1rem))]"
    >
      <form class="flex flex-col gap-3" @submit.prevent="crear">
        <label class="flex flex-col gap-1 text-sm font-medium">
          Título
          <InputText v-model="creando.titulo" maxlength="120" autofocus fluid />
        </label>
        <label class="flex flex-col gap-1 text-sm font-medium">
          Dentro de
          <Select
            v-model="creando.padre"
            :options="opcionesPadre"
            option-label="etiqueta"
            option-value="id"
            fluid
          />
        </label>
        <p class="text-xs text-muted-color">Nace como borrador: publíquelo cuando esté listo.</p>
        <div class="flex justify-end gap-2">
          <Button label="Cancelar" text severity="secondary" @click="creando.visible = false" />
          <Button
            type="submit"
            label="Crear"
            :disabled="!creando.titulo.trim()"
            :loading="creando.guardando"
          />
        </div>
      </form>
    </Dialog>

    <RecursosDialog v-model:visible="biblioteca" />
  </div>
</template>

<script setup lang="ts">
import { useConfirm } from 'primevue/useconfirm'
import { computed, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import { onBeforeRouteLeave, onBeforeRouteUpdate, useRoute, useRouter } from 'vue-router'
import { fetchEntrada } from '@/core/manual/api'
import { filas, iconoDe, recorrer } from '@/core/manual/reglas'
import type { EntradaDetalle, TipoEntrada } from '@/core/manual/tipos'
import OutlineTree from '@/shared/outline/OutlineTree.vue'
import EntradaEditor from './EntradaEditor.vue'
import RecursosDialog from './RecursosDialog.vue'
import { useManualEditorStore } from './store'

defineOptions({ name: 'ManualEditorPage' })

const route = useRoute()
const router = useRouter()
const confirm = useConfirm()
const store = useManualEditorStore()

const id = computed(() =>
  typeof route.params.id === 'string' && route.params.id ? Number(route.params.id) : null,
)
const porId = computed(() => new Map(store.entradas.map((e) => [e.id, e])))
const filasArbol = computed(() => filas(store.arbol))
const esTutorial = (fila: number) => porId.value.get(fila)?.tipo === 'tutorial'

const biblioteca = ref(false)
const editor = ref<InstanceType<typeof EntradaEditor> | null>(null)

const detalle = shallowRef<EntradaDetalle | null>(null)
const cargandoEntrada = ref(false)
const errorEntrada = ref('')

let pedido = 0
async function cargarDetalle(actual: number | null) {
  const n = ++pedido
  errorEntrada.value = ''
  if (actual === null) {
    detalle.value = null
    return
  }
  cargandoEntrada.value = true
  try {
    const r = await fetchEntrada(actual)
    if (n === pedido) detalle.value = r
  } catch (e) {
    if (n !== pedido) return
    detalle.value = null
    errorEntrada.value = e instanceof Error ? e.message : 'No se pudo cargar la entrada.'
  } finally {
    if (n === pedido) cargandoEntrada.value = false
  }
}

watch(id, (actual) => void cargarDetalle(actual), { immediate: true })

function seleccionar(fila: number) {
  if (fila !== id.value) void router.push({ name: 'manual-editar', params: { id: fila } })
}

/** Tras eliminar, lo que no se guardó de esa entrada ya no importa. */
let sinPreguntar = false
async function alEliminar() {
  sinPreguntar = true
  detalle.value = null
  try {
    await router.replace({ name: 'manual-editar', params: {} })
  } finally {
    sinPreguntar = false
  }
}

// ── Crear ────────────────────────────────────────────────────────────────

const creando = reactive({
  visible: false,
  tipo: 'tutorial' as TipoEntrada,
  titulo: '',
  padre: null as number | null,
  guardando: false,
})

/** Los temas en orden de lectura, con sangría, y la raíz. */
const opcionesPadre = computed(() => [
  { id: null, etiqueta: 'La raíz del manual' },
  ...recorrer(store.arbol)
    .filter((n) => n.entrada.tipo === 'tema')
    .map((n) => ({ id: n.entrada.id, etiqueta: `${'— '.repeat(n.nivel)}${n.entrada.titulo}` })),
])

/** Dentro del tema elegido; junto al tutorial elegido; o en la raíz. */
function nueva(tipo: TipoEntrada) {
  const elegida = id.value !== null ? porId.value.get(id.value) : undefined
  Object.assign(creando, {
    visible: true,
    tipo,
    titulo: '',
    padre: elegida ? (elegida.tipo === 'tema' ? elegida.id : elegida.padre) : null,
  })
}

async function crear() {
  if (!creando.titulo.trim()) return
  creando.guardando = true
  try {
    const r = await store.crear(creando.tipo, creando.padre, creando.titulo)
    if (!r) return
    creando.visible = false
    await router.push({ name: 'manual-editar', params: { id: r.id } })
  } finally {
    creando.guardando = false
  }
}

// ── Cambios sin guardar ──────────────────────────────────────────────────

function descartarCambios(): Promise<boolean> | boolean {
  if (sinPreguntar || !editor.value?.sucio) return true
  return new Promise((resolver) =>
    confirm.require({
      header: 'Cambios sin guardar',
      message: 'Esta entrada tiene cambios sin guardar. ¿Descartarlos?',
      acceptLabel: 'Descartar',
      rejectLabel: 'Seguir editando',
      acceptProps: { severity: 'danger' },
      accept: () => resolver(true),
      reject: () => resolver(false),
      onHide: () => resolver(false),
    }),
  )
}

onBeforeRouteUpdate(() => descartarCambios())
onBeforeRouteLeave(() => descartarCambios())

function alCerrarPestana(e: BeforeUnloadEvent) {
  if (editor.value?.sucio) e.preventDefault()
}

onMounted(() => {
  void store.cargar()
  window.addEventListener('beforeunload', alCerrarPestana)
})
onBeforeUnmount(() => window.removeEventListener('beforeunload', alCerrarPestana))
</script>

<style scoped>
.editor {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1rem;
  align-items: start;
}
@container (min-width: 60rem) {
  .editor {
    grid-template-columns: 22rem minmax(0, 1fr);
  }
  .arbol {
    max-height: calc(100dvh - 15rem);
    overflow-y: auto;
  }
}
.panel {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  padding: 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius);
  background: var(--p-content-background);
}
.fila {
  min-width: 0;
  padding: 0.25rem 0.4rem;
  border-radius: var(--p-border-radius-sm);
  text-align: left;
}
.fila:hover {
  background: var(--p-content-hover-background);
}
.fila--actual {
  background: var(--p-highlight-background);
  color: var(--p-highlight-color);
}
</style>
