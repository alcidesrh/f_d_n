<script lang="ts">
  /**
   * La barra de carga arriba de la cabecera, mientras hay peticiones visibles.
   * Solo aparece si la carga dura (`carga.ts`), entra y sale con un fundido y
   * un tramo de luz recorre el borde. Sin animaciones (Apariencia o el
   * sistema) queda una línea quieta.
   */
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { alCambiarCarga } from '#lib/api/http.ts'
  import { duracion } from './arbol.ts'
  import { controlarCarga } from './carga.ts'

  /** Lo que tarda el tramo de luz en cruzar la pantalla, con las animaciones normales. */
  const VUELTA_MS = 1600

  let visible = $state(false)
  let vuelta = $state(VUELTA_MS)

  onMount(() => {
    const control = controlarCarga((v) => {
      if (v) vuelta = duracion(VUELTA_MS)
      visible = v
    })
    const quitar = alCambiarCarga((c) => control.cambiar(c))
    return () => {
      quitar()
      control.detener()
    }
  })
</script>

{#if visible}
  <div
    class="barra pointer-events-none fixed inset-x-0 top-0 z-[70] h-0.5 overflow-hidden"
    class:quieta={!vuelta}
    style:--vuelta="{vuelta}ms"
    aria-hidden="true"
    in:fade={{ duration: duracion(250) }}
    out:fade={{ duration: duracion(450) }}>
    <div class="tramo h-full"></div>
  </div>
{/if}

<style>
  .barra {
    background: color-mix(in oklch, var(--color-jade) 14%, transparent);
  }
  .tramo {
    width: 40%;
    background: linear-gradient(90deg, transparent, var(--color-jade) 35%, var(--color-jade) 65%, transparent);
    box-shadow: 0 0 6px color-mix(in oklch, var(--color-jade) 55%, transparent);
    animation: recorrer var(--vuelta) cubic-bezier(0.45, 0, 0.25, 1) infinite;
    will-change: transform;
  }
  .quieta .tramo {
    width: 100%;
    opacity: 0.75;
    background: var(--color-jade);
    animation: none;
  }
  @keyframes recorrer {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .tramo {
      width: 100%;
      opacity: 0.75;
      background: var(--color-jade);
      animation: none;
    }
  }
</style>
