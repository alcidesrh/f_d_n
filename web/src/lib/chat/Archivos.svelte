<script lang="ts">
  /**
   * Fotos y documentos de un mensaje. Las fotos van en una cuadrícula (una sola
   * conserva su proporción) y se abren a pantalla completa; los documentos son
   * una fila con su nombre y tamaño que se descarga.
   */
  import { tamanoLegible } from '#lib/dominio/chat/modelo.ts'
  import type { Archivo } from '#lib/dominio/chat/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { urlArchivo } from './api.ts'

  let { archivos, mio = false, onver }: { archivos: Archivo[]; mio?: boolean; onver: (fotos: Archivo[], i: number) => void } = $props()
  const fotos = $derived(archivos.filter((a) => a.imagen))
  const documentos = $derived(archivos.filter((a) => !a.imagen))
  const icono = (a: Archivo) => (a.tipo === 'application/pdf' ? 'picture-as-pdf-outline' : /sheet|csv/.test(a.tipo) ? 'table-chart-outline' : 'description-outline')
</script>

{#if fotos.length}
  <div class="grid gap-1 overflow-hidden rounded-md {fotos.length === 1 ? '' : 'grid-cols-2'}">
    {#each fotos.slice(0, 4) as f, i (f.id)}
      <button type="button" class="relative block overflow-hidden bg-realce" onclick={() => onver(fotos, i)} aria-label="Ver {f.nombre}">
        <img
          src={urlArchivo(f)}
          alt=""
          loading="lazy"
          width={f.ancho ?? undefined}
          height={f.alto ?? undefined}
          class="block w-full object-cover {fotos.length === 1 ? 'max-h-80' : 'aspect-square'}" />
        {#if i === 3 && fotos.length > 4}
          <span class="absolute inset-0 grid place-items-center bg-asfalto/60 text-xl font-semibold text-anden">+{fotos.length - 4}</span>
        {/if}
      </button>
    {/each}
  </div>
{/if}
{#each documentos as d (d.id)}
  <a
    href={urlArchivo(d, true)}
    download={d.nombre}
    class="flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm {mio ? 'bg-papel/60 hover:bg-papel' : 'bg-anden hover:bg-realce'}">
    <Icono nombre={icono(d)} tam={22} class="text-tinta-2" />
    <span class="min-w-0 flex-1">
      <span class="block truncate font-medium">{d.nombre}</span>
      <span class="block text-xs text-tinta-3">{tamanoLegible(d.tamano)}</span>
    </span>
    <Icono nombre="download" tam={18} class="text-tinta-3" />
  </a>
{/each}
