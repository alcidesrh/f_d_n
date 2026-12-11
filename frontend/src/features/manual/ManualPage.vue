<!--
  Manual de uso (ADR-083), `/manual/:id?`: el índice de temas y tutoriales a
  un lado (arriba y plegable en el teléfono) y la entrada elegida. Sin
  entrada, la portada con los temas principales. Un tema muestra lo que
  tiene dentro; un tutorial, su contenido con la plantilla de bloques y el
  anterior y el siguiente en orden de lectura. Cualquiera con sesión lo lee
  tal como está publicado; quien tiene `manual.editar` ve además los
  borradores (marcados, con un aviso de cuántos hay) y el botón para editar.
-->
<template>
  <div class="@container flex flex-col gap-3">
    <Toolbar>
      <template #start>
        <PageHead title="" />
      </template>
      <template #end>
        <RouterLink
          v-if="puedeEditar"
          :to="{ name: 'manual-editar', params: { id: id ?? undefined } }"
          class="p-button p-button-sm p-button-outlined"
        >
          <icon name="edit-outline" class="mr-1" />Editar el manual
        </RouterLink>
      </template>
    </Toolbar>

    <Message v-if="errorIndice" severity="error" :closable="false">{{ errorIndice }}</Message>
    <Message v-else-if="borradores" severity="warn" :closable="false" class="mx-2">
      {{
        borradores === 1 ? 'Hay 1 entrada en borrador' : `Hay ${borradores} entradas en borrador`
      }}
      (marcadas «Borrador»): usted las ve porque edita el manual, pero los demás no. Publíquelas con
      «Publicar» en
      <RouterLink :to="{ name: 'manual-editar', params: { id: id ?? undefined } }" class="underline"
        >Editar el manual</RouterLink
      >.
    </Message>

    <div class="manual px-2">
      <aside class="manual-lado" aria-label="Índice">
        <IconField>
          <InputIcon><icon name="search" /></InputIcon>
          <InputText
            v-model="busqueda"
            placeholder="Buscar en el manual"
            aria-label="Buscar en el manual"
            fluid
          />
        </IconField>
        <Button
          class="boton-indice"
          :label="indiceAbierto ? 'Ocultar el índice' : 'Ver el índice'"
          severity="secondary"
          outlined
          size="small"
          :aria-expanded="indiceAbierto"
          @click="indiceAbierto = !indiceAbierto"
        >
          <template #icon><icon name="toc" class="mr-1" /></template>
        </Button>
        <div class="arbol" :class="{ 'arbol--abierto': indiceAbierto || !!busqueda.trim() }">
          <Skeleton v-if="cargandoIndice && !entradas.length" height="12rem" />
          <ManualIndice v-else :arbol="arbol" :actual="id" :visibles="visibles" />
        </div>
      </aside>

      <main class="min-w-0">
        <Skeleton v-if="cargandoEntrada" height="20rem" />

        <Message v-else-if="errorEntrada" severity="warn" :closable="false">{{
          errorEntrada
        }}</Message>

        <section v-else-if="id === null" class="flex flex-col gap-4">
          <header>
            <h1 class="text-xl font-semibold">Manual de uso</h1>
            <p class="text-muted-color">
              Tutoriales con videos, imágenes y documentos, ordenados por tema.
            </p>
          </header>
          <ManualTarjetas v-if="arbol.length" :nodos="arbol" />
          <p v-else-if="!cargandoIndice" class="py-10 text-center text-muted-color">
            Todavía no hay nada publicado.
            <template v-if="puedeEditar">
              Créelos en
              <RouterLink :to="{ name: 'manual-editar' }" class="text-primary underline"
                >Editar el manual</RouterLink
              >.
            </template>
          </p>
        </section>

        <article v-else-if="entrada" class="entrada">
          <nav class="migas" aria-label="Ubicación">
            <RouterLink :to="{ name: 'manual' }">Manual</RouterLink>
            <template v-for="a in camino" :key="a.id">
              <icon name="chevron-right" sm class="text-muted-color" />
              <RouterLink :to="{ name: 'manual', params: { id: a.id } }">{{ a.titulo }}</RouterLink>
            </template>
          </nav>

          <header class="flex items-start gap-3">
            <span class="icono"><icon :name="iconoDe(entrada)" lg /></span>
            <div class="min-w-0 flex-1">
              <h1 class="flex flex-wrap items-center gap-2 text-xl font-semibold">
                {{ entrada.titulo }}
                <Tag v-if="!entrada.visible" value="Borrador" severity="warn" />
              </h1>
              <p v-if="entrada.resumen" class="text-muted-color">{{ entrada.resumen }}</p>
            </div>
          </header>

          <template v-if="entrada.tipo === 'tutorial'">
            <ManualBloques
              v-if="entrada.bloques.length"
              :bloques="entrada.bloques"
              :recursos="entrada.recursos"
            />
            <p v-else class="py-6 text-center text-muted-color">
              Este tutorial todavía no tiene contenido.
            </p>

            <nav
              v-if="orden.anterior || orden.siguiente"
              class="vecinos"
              aria-label="Otros tutoriales"
            >
              <RouterLink
                v-if="orden.anterior"
                :to="{ name: 'manual', params: { id: orden.anterior.id } }"
                class="vecino"
              >
                <span class="text-xs text-muted-color"><icon name="arrow-back" sm /> Anterior</span>
                <span class="truncate font-medium">{{ orden.anterior.titulo }}</span>
              </RouterLink>
              <span v-else />
              <RouterLink
                v-if="orden.siguiente"
                :to="{ name: 'manual', params: { id: orden.siguiente.id } }"
                class="vecino vecino--siguiente"
              >
                <span class="text-xs text-muted-color"
                  >Siguiente <icon name="arrow-forward" sm
                /></span>
                <span class="truncate font-medium">{{ orden.siguiente.titulo }}</span>
              </RouterLink>
            </nav>
          </template>

          <template v-else>
            <ManualTarjetas v-if="hijos.length" :nodos="hijos" />
            <p v-else class="py-6 text-center text-muted-color">
              Este tema todavía no tiene contenido.
            </p>
          </template>

          <p class="text-xs text-muted-color">
            Actualizado el {{ fecha(entrada.actualizadoEn)
            }}<template v-if="entrada.actualizadoPor"> por {{ entrada.actualizadoPor }}</template
            >.
          </p>
        </article>
      </main>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, shallowRef, watch } from 'vue'
import { useRoute } from 'vue-router'
import { HttpError } from '@/core/http'
import { fetchEntrada, fetchIndice } from '@/core/manual/api'
import {
  ancestros,
  construirArbol,
  filtrar,
  iconoDe,
  recorrer,
  vecinos,
} from '@/core/manual/reglas'
import type { EntradaDetalle, EntradaIndice } from '@/core/manual/tipos'
import ManualBloques from './ManualBloques.vue'
import ManualIndice from './ManualIndice.vue'
import ManualTarjetas from './ManualTarjetas.vue'

defineOptions({ name: 'ManualPage' })

const route = useRoute()
const id = computed(() =>
  typeof route.params.id === 'string' && route.params.id ? Number(route.params.id) : null,
)

const entradas = shallowRef<EntradaIndice[]>([])
const puedeEditar = ref(false)
const cargandoIndice = ref(false)
const errorIndice = ref('')

const arbol = computed(() => construirArbol(entradas.value))
/** Solo llegan a quien edita. */
const borradores = computed(() => entradas.value.filter((e) => !e.visible).length)
const busqueda = ref('')
const visibles = computed(() => filtrar(arbol.value, busqueda.value))
const indiceAbierto = ref(false)

const entrada = shallowRef<EntradaDetalle | null>(null)
const cargandoEntrada = ref(false)
const errorEntrada = ref('')

const camino = computed(() => (entrada.value ? ancestros(entradas.value, entrada.value.id) : []))
const hijos = computed(() =>
  id.value === null
    ? []
    : (recorrer(arbol.value).find((n) => n.entrada.id === id.value)?.hijos ?? []),
)
const orden = computed(() =>
  id.value === null ? { anterior: null, siguiente: null } : vecinos(arbol.value, id.value),
)

const FECHA = new Intl.DateTimeFormat('es-GT', { dateStyle: 'long' })
const fecha = (iso: string) => FECHA.format(new Date(iso))

async function cargarIndice() {
  cargandoIndice.value = true
  errorIndice.value = ''
  try {
    const r = await fetchIndice()
    puedeEditar.value = r.puedeEditar
    // Quien edita ve también los borradores (marcados): si no, un tema con todo en borrador parece vacío.
    entradas.value = r.puedeEditar ? (await fetchIndice(true)).entradas : r.entradas
  } catch (e) {
    errorIndice.value = e instanceof Error ? e.message : 'No se pudo cargar el manual.'
  } finally {
    cargandoIndice.value = false
  }
}

let pedido = 0
async function cargarEntrada(actual: number | null) {
  const n = ++pedido
  errorEntrada.value = ''
  if (actual === null) {
    entrada.value = null
    return
  }
  cargandoEntrada.value = true
  try {
    const r = await fetchEntrada(actual)
    if (n === pedido) entrada.value = r
  } catch (e) {
    if (n !== pedido) return
    entrada.value = null
    errorEntrada.value =
      e instanceof HttpError && e.status === 404
        ? 'Esa entrada del manual no existe o todavía no está publicada.'
        : e instanceof Error
          ? e.message
          : 'No se pudo cargar la entrada.'
  } finally {
    if (n === pedido) cargandoEntrada.value = false
  }
}

watch(
  id,
  (actual) => {
    indiceAbierto.value = false
    void cargarEntrada(actual)
  },
  { immediate: true },
)

onMounted(() => void cargarIndice())
</script>

<style scoped>
.manual {
  display: grid;
  gap: 1.25rem;
  align-items: start;
  max-width: 72rem;
}
.manual-lado {
  display: grid;
  gap: 0.5rem;
  min-width: 0;
}
.arbol {
  display: none;
}
.arbol--abierto {
  display: block;
}
@container (min-width: 48rem) {
  .manual {
    grid-template-columns: 17rem minmax(0, 1fr);
  }
  .manual-lado {
    position: sticky;
    top: 0.5rem;
    max-height: calc(100dvh - 8rem);
    overflow-y: auto;
  }
  .arbol {
    display: block;
  }
  .boton-indice {
    display: none;
  }
}
.entrada {
  display: grid;
  gap: 1.25rem;
  max-width: 52rem;
}
.migas {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.85rem;
  a {
    color: var(--p-text-muted-color);
    text-decoration: none;
  }
  a:hover {
    color: var(--p-primary-color);
  }
}
.icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: var(--p-border-radius-md);
  background: var(--p-highlight-background);
  color: var(--p-primary-color);
}
.vecinos {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
  padding-top: 1rem;
  border-top: 1px solid var(--p-content-border-color);
}
@container (min-width: 40rem) {
  .vecinos {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.vecino {
  display: grid;
  gap: 0.15rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  color: inherit;
  text-decoration: none;
}
.vecino:hover {
  border-color: var(--p-primary-color);
}
.vecino--siguiente {
  text-align: right;
}
</style>
