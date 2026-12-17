<script lang="ts">
  /**
   * La plantilla de un tutorial (ADR-083): sus bloques en orden con un
   * diseño fijo. Subtítulos, texto, avisos, imágenes (se abren en grande),
   * videos (al empezar uno se pausan los demás) y documentos (un PDF se abre
   * en el navegador; lo demás se descarga). La usan la lectura y la vista
   * previa del editor.
   */
  import { tamano } from '#lib/dominio/correo/modelo.ts'
  import type { Bloque, BloqueArchivo, Recurso, TonoAviso } from '#lib/dominio/manual/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { urlRecurso } from './api.ts'
  import Texto from './Texto.svelte'

  let { bloques, recursos }: { bloques: Bloque[]; recursos: Record<string, Recurso> } = $props()

  const AVISOS: Record<TonoAviso, { titulo: string; icono: string; tono: string }> = {
    info: { titulo: 'Para saber', icono: 'info-outline', tono: 'bg-realce text-tinta [&_.icono]:text-tinta-2' },
    consejo: { titulo: 'Consejo', icono: 'lightbulb-outline', tono: 'bg-jade-suave text-tinta [&_.icono]:text-jade' },
    advertencia: { titulo: 'Atención', icono: 'warning-outline', tono: 'bg-ambar-suave text-tinta [&_.icono]:text-ambar' },
  }
  const ICONO_FALTA = { imagen: 'image-outline', video: 'smart-display-outline', documento: 'description-outline' }

  const archivo = (b: BloqueArchivo): Recurso | null => (b.recurso === null ? null : (recursos[String(b.recurso)] ?? null))
  const esPdf = (r: Recurso) => r.mime === 'application/pdf'

  const videos: (HTMLVideoElement | null)[] = $state([])
  function pausarOtros(actual: number) {
    videos.forEach((v, i) => i !== actual && v && !v.paused && v.pause())
  }
</script>

<div class="flex flex-col gap-5 text-[0.9375rem] leading-relaxed text-tinta">
  {#each bloques as b, i (i)}
    {#if b.tipo === 'titulo'}
      <h2 class="mt-3 text-lg font-semibold tracking-tight text-tinta">{b.texto}</h2>
    {:else if b.tipo === 'texto'}
      <Texto texto={b.texto} />
    {:else if b.tipo === 'aviso'}
      {@const a = AVISOS[b.tono]}
      <aside class="flex gap-3 rounded-md px-4 py-3 {a.tono}">
        <Icono nombre={a.icono} tam={20} class="icono mt-0.5 shrink-0" />
        <div class="min-w-0 flex-1">
          <p class="mb-1 text-sm font-semibold">{a.titulo}</p>
          <Texto texto={b.texto} />
        </div>
      </aside>
    {:else}
      {@const r = archivo(b)}
      {#if !r}
        <div class="flex items-center gap-2 rounded-md border border-dashed border-linea-2 px-4 py-6 text-sm text-tinta-2">
          <Icono nombre={ICONO_FALTA[b.tipo]} tam={20} />
          {b.recurso === null ? 'Sin archivo: elija uno.' : 'El archivo ya no está disponible.'}
        </div>
      {:else if b.tipo === 'imagen'}
        <figure class="flex flex-col gap-2">
          <a href={urlRecurso(r)} target="_blank" rel="noopener" aria-label="Ver {b.pie ?? r.nombre} en grande" class="block overflow-hidden rounded-md border border-linea">
            <img src={urlRecurso(r)} alt={b.pie ?? r.nombre} width={r.ancho ?? undefined} height={r.alto ?? undefined} loading="lazy" class="h-auto w-full" />
          </a>
          {#if b.pie}<figcaption class="text-sm text-tinta-2">{b.pie}</figcaption>{/if}
        </figure>
      {:else if b.tipo === 'video'}
        <figure class="flex flex-col gap-2">
          <!-- svelte-ignore a11y_media_has_caption -->
          <video bind:this={videos[i]} src="{urlRecurso(r)}#t=0.5" controls preload="metadata" playsinline onplay={() => pausarOtros(i)} class="aspect-video w-full rounded-md bg-asfalto"></video>
          {#if b.pie}<figcaption class="text-sm text-tinta-2">{b.pie}</figcaption>{/if}
        </figure>
      {:else}
        {@const pdf = esPdf(r)}
        <a href={urlRecurso(r, !pdf)} target={pdf ? '_blank' : undefined} rel="noopener" class="flex items-center gap-3 rounded-md border border-linea-2 px-4 py-3 hover:border-tinta-3">
          <Icono nombre={pdf ? 'picture-as-pdf-outline' : 'description-outline'} tam={28} class="shrink-0 text-tinta-2" />
          <span class="min-w-0 flex-1">
            <span class="block truncate font-medium">{b.pie ?? r.nombre}</span>
            <span class="block truncate text-sm text-tinta-2">{r.nombre}, {tamano(r.tamano)}</span>
          </span>
          <span class="flex shrink-0 items-center gap-1 text-sm font-medium text-jade">
            {pdf ? 'Abrir' : 'Descargar'}<Icono nombre={pdf ? 'open-in-new' : 'download'} tam={18} />
          </span>
        </a>
      {/if}
    {/if}
  {/each}
</div>
