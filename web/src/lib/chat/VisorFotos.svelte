<script lang="ts">
  /** Fotos de un mensaje a pantalla completa: flechas o teclado para pasar, Escape para salir. */
  import type { Archivo } from '#lib/dominio/chat/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { urlArchivo } from './api.ts'

  let { fotos, inicio = 0, oncerrar }: { fotos: Archivo[]; inicio?: number; oncerrar: () => void } = $props()
  let i = $state(0)
  $effect.pre(() => {
    i = inicio
  })
  const actual = $derived(fotos[i])
  const mover = (d: number) => (i = (i + d + fotos.length) % fotos.length)

  function teclas(e: KeyboardEvent) {
    if (e.key === 'Escape') oncerrar()
    else if (e.key === 'ArrowRight' && fotos.length > 1) mover(1)
    else if (e.key === 'ArrowLeft' && fotos.length > 1) mover(-1)
  }
</script>

<svelte:window onkeydown={teclas} />

{#if actual}
  <div class="fixed inset-0 z-[60] flex flex-col bg-asfalto/95 text-anden" role="dialog" aria-modal="true" aria-label="Foto {i + 1} de {fotos.length}">
    <header class="flex items-center gap-2 px-3 pt-[max(0.5rem,env(safe-area-inset-top))] pb-2">
      <p class="min-w-0 flex-1 truncate text-sm">{actual.nombre}{#if fotos.length > 1}<span class="ml-2 text-anden/60">{i + 1} de {fotos.length}</span>{/if}</p>
      <a href={urlArchivo(actual, true)} download={actual.nombre} class="grid size-10 place-items-center rounded-md hover:bg-anden/10" aria-label="Descargar"><Icono nombre="download" /></a>
      <button class="grid size-10 place-items-center rounded-md hover:bg-anden/10" aria-label="Cerrar" onclick={oncerrar}><Icono nombre="close" /></button>
    </header>
    <div class="relative flex min-h-0 flex-1 items-center justify-center p-2">
      <img src={urlArchivo(actual)} alt={actual.nombre} class="max-h-full max-w-full object-contain" />
      {#if fotos.length > 1}
        <button class="absolute left-2 grid size-11 place-items-center rounded-full bg-asfalto/60 hover:bg-asfalto" aria-label="Anterior" onclick={() => mover(-1)}><Icono nombre="chevron-left" /></button>
        <button class="absolute right-2 grid size-11 place-items-center rounded-full bg-asfalto/60 hover:bg-asfalto" aria-label="Siguiente" onclick={() => mover(1)}><Icono nombre="chevron-right" /></button>
      {/if}
    </div>
  </div>
{/if}
