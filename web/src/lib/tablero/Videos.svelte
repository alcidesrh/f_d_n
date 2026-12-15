<script lang="ts">
  /**
   * Los videos cortos sobre el nuevo sistema y el manual, en una franja que se
   * pliega (y se recuerda plegada): quien ya los vio no carga con ellos.
   * Al empezar uno se pausa el que sonaba.
   */
  import { enlace } from '#lib/pantallas.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { clave }: { clave: string } = $props()
  const VIDEOS = [
    { archivo: 'introduccion.mp4', titulo: 'Introducción' },
    { archivo: 'boleto.mp4', titulo: 'Boleto' },
    { archivo: 'intermedias.mp4', titulo: 'Intermedias' },
    { archivo: 'reasignar&anular.mp4', titulo: 'Reasignar y anular' },
    { archivo: 'chat&correo.mp4', titulo: 'Chat y correo' },
  ]
  const manual = enlace('manual')
  let abierto = $state(leer())
  const elementos: HTMLVideoElement[] = $state([])

  function leer(): boolean {
    try {
      return localStorage.getItem(clave) !== 'plegado'
    } catch {
      return true
    }
  }
  function alternar() {
    abierto = !abierto
    try {
      localStorage.setItem(clave, abierto ? 'abierto' : 'plegado')
    } catch {
      /* sin almacenamiento: solo no se recuerda */
    }
  }
  const pausarOtros = (i: number) => elementos.forEach((v, j) => j !== i && v && !v.paused && v.pause())
</script>

<section aria-label="Videos sobre el nuevo sistema" class="rounded-lg border border-linea bg-papel">
  <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
    <button type="button" class="flex items-center gap-2 font-semibold" aria-expanded={abierto} onclick={alternar}>
      <Icono nombre="smart-display-outline" class="text-jade" />Cómo se usa el sistema nuevo
      <Icono nombre={abierto ? 'expand-less' : 'expand-more'} class="text-tinta-3" />
    </button>
    {#if manual}<a href={manual} class="inline-flex items-center gap-1.5 text-sm font-medium text-jade underline-offset-2 hover:underline"><Icono nombre="menu-book-outline" tam={18} />Leer el manual completo</a>{/if}
  </div>
  {#if abierto}
    <div class="flex snap-x gap-3 overflow-x-auto px-4 pb-4">
      {#each VIDEOS as v, i (v.archivo)}
        <figure class="w-64 shrink-0 snap-start">
          <!-- svelte-ignore a11y_media_has_caption -->
          <video bind:this={elementos[i]} src="/videos/{encodeURIComponent(v.archivo)}#t=0.5" controls preload="metadata" playsinline class="aspect-video w-full rounded-md bg-asfalto" onplay={() => pausarOtros(i)}></video>
          <figcaption class="mt-1.5 text-sm text-tinta-2">{i + 1}. {v.titulo}</figcaption>
        </figure>
      {/each}
    </div>
  {/if}
</section>
