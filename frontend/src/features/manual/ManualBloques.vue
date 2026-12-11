<!--
  Plantilla de un tutorial (ADR-083): pinta sus bloques en orden con un
  diseño fijo. Subtítulos, texto, avisos (info, consejo, advertencia),
  imágenes (se abren en grande), videos (al empezar uno se pausan los demás)
  y documentos (PDF en el navegador; lo demás se descarga). La usan la
  lectura y la vista previa del editor.
-->
<template>
  <div class="manual-bloques">
    <template v-for="(b, i) in bloques" :key="i">
      <h2 v-if="b.tipo === 'titulo'" class="m-titulo">{{ b.texto }}</h2>

      <ManualTexto v-else-if="b.tipo === 'texto'" :texto="b.texto" />

      <aside v-else-if="b.tipo === 'aviso'" class="m-aviso" :class="`m-aviso--${b.tono}`">
        <icon :name="AVISOS[b.tono].icono" class="mt-0.5 shrink-0" />
        <div class="min-w-0 flex-1">
          <p class="m-aviso-titulo">{{ AVISOS[b.tono].titulo }}</p>
          <ManualTexto :texto="b.texto" />
        </div>
      </aside>

      <template v-else>
        <div v-if="!archivo(b)" class="m-falta">
          <icon
            :name="
              b.tipo === 'video'
                ? 'smart-display-outline'
                : b.tipo === 'imagen'
                  ? 'image-outline'
                  : 'description-outline'
            "
          />
          {{ b.recurso === null ? 'Sin archivo: elija uno.' : 'El archivo ya no está disponible.' }}
        </div>

        <figure v-else-if="b.tipo === 'imagen'" class="m-figura">
          <a
            :href="urlRecurso(archivo(b)!)"
            target="_blank"
            rel="noopener"
            :aria-label="`Ver ${b.pie ?? archivo(b)!.nombre} en grande`"
          >
            <img
              :src="urlRecurso(archivo(b)!)"
              :alt="b.pie ?? archivo(b)!.nombre"
              :width="archivo(b)!.ancho ?? undefined"
              :height="archivo(b)!.alto ?? undefined"
              loading="lazy"
            />
          </a>
          <figcaption v-if="b.pie">{{ b.pie }}</figcaption>
        </figure>

        <figure v-else-if="b.tipo === 'video'" class="m-figura">
          <video
            :ref="(el) => (videos[i] = el as HTMLVideoElement | null)"
            :src="`${urlRecurso(archivo(b)!)}#t=0.5`"
            controls
            preload="metadata"
            playsinline
            @play="pausarOtros(i)"
          />
          <figcaption v-if="b.pie">{{ b.pie }}</figcaption>
        </figure>

        <a
          v-else
          class="m-documento"
          :href="urlRecurso(archivo(b)!, !esPdf(archivo(b)!))"
          :target="esPdf(archivo(b)!) ? '_blank' : undefined"
          rel="noopener"
        >
          <icon
            :name="esPdf(archivo(b)!) ? 'picture-as-pdf-outline' : 'description-outline'"
            lg
            class="text-primary"
          />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium">{{ b.pie ?? archivo(b)!.nombre }}</span>
            <span class="block truncate text-sm text-muted-color"
              >{{ archivo(b)!.nombre }} · {{ bytes(archivo(b)!.tamano) }}</span
            >
          </span>
          <span class="flex items-center gap-1 text-sm text-primary">
            {{ esPdf(archivo(b)!) ? 'Abrir' : 'Descargar' }}
            <icon :name="esPdf(archivo(b)!) ? 'open-in-new' : 'download'" />
          </span>
        </a>
      </template>
    </template>
  </div>
</template>

<script setup lang="ts">
import { urlRecurso } from '@/core/manual/api'
import type { Bloque, BloqueArchivo, Recurso, TonoAviso } from '@/core/manual/tipos'
import { bytes } from '@/core/sistema/api'
import ManualTexto from './ManualTexto.vue'

const props = defineProps<{ bloques: Bloque[]; recursos: Record<string, Recurso> }>()

const AVISOS: Record<TonoAviso, { titulo: string; icono: string }> = {
  info: { titulo: 'Para saber', icono: 'info-outline' },
  consejo: { titulo: 'Consejo', icono: 'lightbulb-outline' },
  advertencia: { titulo: 'Atención', icono: 'warning-outline' },
}

const archivo = (b: BloqueArchivo): Recurso | null =>
  b.recurso === null ? null : (props.recursos[String(b.recurso)] ?? null)
const esPdf = (r: Recurso) => r.mime === 'application/pdf'

const videos: (HTMLVideoElement | null)[] = []
function pausarOtros(actual: number) {
  videos.forEach((v, i) => i !== actual && v && !v.paused && v.pause())
}
</script>

<style scoped>
.manual-bloques {
  display: grid;
  gap: 1.25rem;
  min-width: 0;
}
.m-titulo {
  margin: 0.75rem 0 -0.25rem;
  font-size: 1.15rem;
  font-weight: 600;
}
.m-aviso {
  display: flex;
  gap: 0.75rem;
  padding: 0.85rem 1rem;
  border-left: 4px solid var(--m-aviso-borde);
  border-radius: var(--p-border-radius-md);
  background: var(--m-aviso-fondo);
}
.m-aviso--info {
  --m-aviso-borde: var(--c-info);
  --m-aviso-fondo: var(--c-info-soft);
}
.m-aviso--consejo {
  --m-aviso-borde: var(--c-success);
  --m-aviso-fondo: var(--c-success-soft);
}
.m-aviso--advertencia {
  --m-aviso-borde: var(--c-warning);
  --m-aviso-fondo: var(--c-warning-soft);
}
.m-aviso-titulo {
  margin: 0 0 0.25rem;
  font-size: 0.8rem;
  font-weight: 600;
  letter-spacing: 0.03em;
  text-transform: uppercase;
}
.m-figura {
  display: grid;
  gap: 0.5rem;
  margin: 0;
}
.m-figura img,
.m-figura video {
  display: block;
  width: 100%;
  height: auto;
  border-radius: var(--p-border-radius-md);
  border: 1px solid var(--p-content-border-color);
}
.m-figura video {
  aspect-ratio: 16 / 9;
  background: #000;
}
figcaption {
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
  text-align: center;
}
.m-documento {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.75rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  background: var(--p-content-background);
  color: inherit;
  text-decoration: none;
}
.m-documento:hover {
  border-color: var(--p-primary-color);
}
.m-falta {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 1.5rem;
  border: 1px dashed var(--p-content-border-color);
  border-radius: var(--p-border-radius-md);
  color: var(--p-text-muted-color);
  justify-content: center;
}
</style>
