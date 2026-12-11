<!--
  Contenido de un tutorial en edición: los bloques en orden, cada uno con
  sus campos, para subir, bajar o quitar; abajo, agregar uno de cada tipo.
  Los de archivo se eligen (o suben) en la biblioteca; `recursos` guarda
  los elegidos para la vista previa.
-->
<template>
  <div class="flex flex-col gap-3">
    <p
      v-if="!bloques.length"
      class="rounded-lg border border-dashed border-surface-300 p-6 text-center text-muted-color"
    >
      Todavía no tiene contenido. Agregue bloques con los botones de abajo: texto, subtítulos,
      avisos, imágenes, videos y documentos.
    </p>

    <section
      v-for="(b, i) in bloques"
      :key="claves[i]"
      class="bloque"
      :aria-label="`Bloque ${i + 1}: ${tipoDe(b).etiqueta}`"
    >
      <header class="flex items-center gap-1">
        <icon :name="tipoDe(b).icono" class="text-primary" />
        <span class="flex-1 pl-1 text-sm font-medium">{{ tipoDe(b).etiqueta }}</span>
        <Button
          text
          rounded
          size="small"
          severity="secondary"
          :disabled="i === 0"
          aria-label="Subir el bloque"
          v-tooltip.top="'Subir'"
          @click="mover(i, -1)"
        >
          <template #icon><icon name="arrow-upward" /></template>
        </Button>
        <Button
          text
          rounded
          size="small"
          severity="secondary"
          :disabled="i === bloques.length - 1"
          aria-label="Bajar el bloque"
          v-tooltip.top="'Bajar'"
          @click="mover(i, 1)"
        >
          <template #icon><icon name="arrow-downward" /></template>
        </Button>
        <Button
          text
          rounded
          size="small"
          severity="danger"
          aria-label="Quitar el bloque"
          v-tooltip.top="'Quitar'"
          @click="quitar(i)"
        >
          <template #icon><icon name="delete-outline" /></template>
        </Button>
      </header>

      <InputText
        v-if="b.tipo === 'titulo'"
        :model-value="b.texto"
        placeholder="Subtítulo"
        maxlength="160"
        aria-label="Subtítulo"
        fluid
        @update:model-value="cambiar(i, { texto: $event ?? '' })"
      />

      <Textarea
        v-else-if="b.tipo === 'texto'"
        :model-value="b.texto"
        auto-resize
        rows="4"
        placeholder="Escriba aquí. Una línea en blanco separa párrafos."
        aria-label="Texto"
        fluid
        @update:model-value="cambiar(i, { texto: $event })"
      />

      <template v-else-if="b.tipo === 'aviso'">
        <SelectButton
          :model-value="b.tono"
          :options="TONOS"
          option-label="etiqueta"
          option-value="valor"
          :allow-empty="false"
          size="small"
          aria-label="Tipo de aviso"
          @update:model-value="cambiar(i, { tono: $event })"
        />
        <Textarea
          :model-value="b.texto"
          auto-resize
          rows="2"
          placeholder="Lo que conviene saber o tener en cuenta."
          aria-label="Texto del aviso"
          fluid
          @update:model-value="cambiar(i, { texto: $event })"
        />
      </template>

      <template v-else>
        <div class="archivo">
          <template v-if="archivo(b)">
            <img
              v-if="b.tipo === 'imagen'"
              :src="urlRecurso(archivo(b)!)"
              alt=""
              class="miniatura"
            />
            <icon
              v-else
              :name="b.tipo === 'video' ? 'smart-display-outline' : 'description-outline'"
              xl
              class="text-primary"
            />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{{ archivo(b)!.nombre }}</span>
              <span class="block text-xs text-muted-color">{{ bytes(archivo(b)!.tamano) }}</span>
            </span>
          </template>
          <span v-else class="flex-1 text-sm text-muted-color">Sin archivo.</span>
          <Button
            :label="b.recurso === null ? `Elegir ${tipoDe(b).etiqueta.toLowerCase()}` : 'Cambiar'"
            size="small"
            :outlined="b.recurso !== null"
            @click="eligiendo = { indice: i, tipo: b.tipo }"
          />
        </div>
        <InputText
          :model-value="b.pie ?? ''"
          :placeholder="
            b.tipo === 'documento' ? 'Título del documento (si no, su nombre)' : 'Pie (opcional)'
          "
          maxlength="300"
          aria-label="Pie"
          fluid
          @update:model-value="cambiar(i, { pie: $event || null })"
        />
      </template>
    </section>

    <div class="agregar">
      <span class="text-sm text-muted-color">Agregar:</span>
      <Button
        v-for="t in TIPOS_BLOQUE"
        :key="t.tipo"
        :label="t.etiqueta"
        size="small"
        severity="secondary"
        outlined
        @click="agregar(t.tipo)"
      >
        <template #icon><icon :name="t.icono" class="mr-1" /></template>
      </Button>
    </div>
    <p class="text-xs text-muted-color">
      En el texto: una línea en blanco separa párrafos; «- » al principio de una línea hace una
      viñeta y «1. » un paso; **así** queda en negrita; [texto](manual:12) enlaza a la entrada 12
      del manual y [texto](https://…) a una página.
    </p>

    <RecursosDialog
      :visible="eligiendo !== null"
      :tipo="eligiendo?.tipo ?? null"
      @update:visible="!$event && (eligiendo = null)"
      @elegir="alElegir"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, watch } from 'vue'
import { urlRecurso } from '@/core/manual/api'
import { bloqueNuevo, moverBloque, TIPOS_BLOQUE } from '@/core/manual/reglas'
import type {
  Bloque,
  BloqueArchivo,
  Recurso,
  TipoBloque,
  TipoRecurso,
  TonoAviso,
} from '@/core/manual/tipos'
import { bytes } from '@/core/sistema/api'
import RecursosDialog from './RecursosDialog.vue'

const bloques = defineModel<Bloque[]>('bloques', { required: true })
const recursos = defineModel<Record<string, Recurso>>('recursos', { required: true })

const TONOS: { etiqueta: string; valor: TonoAviso }[] = [
  { etiqueta: 'Consejo', valor: 'consejo' },
  { etiqueta: 'Para saber', valor: 'info' },
  { etiqueta: 'Atención', valor: 'advertencia' },
]

const tipoDe = (b: Bloque) => TIPOS_BLOQUE.find((t) => t.tipo === b.tipo)!
const archivo = (b: BloqueArchivo) =>
  b.recurso === null ? null : (recursos.value[String(b.recurso)] ?? null)

/** Clave estable de cada bloque para el v-for (los bloques se reemplazan en cada cambio). */
let siguiente = 0
const claves = ref<number[]>(bloques.value.map(() => siguiente++))
watch(
  () => bloques.value.length,
  (n) => {
    if (n !== claves.value.length) claves.value = bloques.value.map(() => siguiente++)
  },
)

function cambiar(i: number, cambio: Partial<Record<string, unknown>>) {
  bloques.value = bloques.value.map((b, j) => (j === i ? ({ ...b, ...cambio } as Bloque) : b))
}

function mover(i: number, delta: number) {
  claves.value = moverBloque(claves.value, i, delta)
  bloques.value = moverBloque(bloques.value, i, delta)
}

function quitar(i: number) {
  claves.value = claves.value.filter((_, j) => j !== i)
  bloques.value = bloques.value.filter((_, j) => j !== i)
}

/** El bloque para el que se elige archivo en la biblioteca, con su tipo. */
const eligiendo = ref<{ indice: number; tipo: TipoRecurso } | null>(null)

function agregar(tipo: TipoBloque) {
  // `bloques.value` sigue con la lista vieja hasta que el padre la devuelva: el índice sale de la nueva.
  const nuevos = [...bloques.value, bloqueNuevo(tipo)]
  claves.value = [...claves.value, siguiente++]
  bloques.value = nuevos
  // Un bloque de archivo nace pidiendo el archivo.
  if (tipo === 'imagen' || tipo === 'video' || tipo === 'documento')
    eligiendo.value = { indice: nuevos.length - 1, tipo }
}

function alElegir(r: Recurso) {
  if (eligiendo.value === null) return
  recursos.value = { ...recursos.value, [String(r.id)]: r }
  cambiar(eligiendo.value.indice, { recurso: r.id })
  eligiendo.value = null
}
</script>

<style scoped>
.bloque {
  display: grid;
  gap: 0.6rem;
  padding: 0.6rem 0.75rem 0.85rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: var(--p-content-background);
}
.bloque:focus-within {
  border-color: var(--p-primary-color);
}
.archivo {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.75rem;
}
.miniatura {
  width: 4.5rem;
  height: 3rem;
  object-fit: cover;
  border-radius: var(--p-border-radius-sm);
}
.agregar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
}
</style>
