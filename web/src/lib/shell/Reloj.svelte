<script lang="ts">
  import { onMount } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import { fechaDeHoy, partesHora } from '#lib/dominio/tiempo/guatemala.ts'

  /**
   * La hora de Guatemala arriba de la barra lateral; cambia al empezar cada
   * minuto. Con la barra en «solo íconos» queda la hora sola, más chica.
   */
  let { compacto = false, ...resto }: { compacto?: boolean } & HTMLAttributes<HTMLElement> = $props()

  let ahora = $state(new Date())
  const partes = $derived(partesHora(ahora))
  const fecha = $derived(fechaDeHoy(ahora))

  onMount(() => {
    let espera: ReturnType<typeof setTimeout>
    const siguiente = () => {
      ahora = new Date()
      espera = setTimeout(siguiente, 60_000 - (Date.now() % 60_000) + 50)
    }
    siguiente()
    return () => clearTimeout(espera)
  })
</script>

<time class="flex min-w-0 flex-col whitespace-nowrap {compacto ? 'items-center' : ''}" datetime={ahora.toISOString()} title="Hora de Guatemala, {fecha}" {...resto}>
  {#if compacto}
    <span class="letrero text-lg font-bold">{partes.hora}</span>
    <span class="text-[0.625rem] leading-none text-tinta-3">{partes.periodo}</span>
  {:else}
    <span class="flex items-baseline gap-1.5"><span class="letrero text-[1.75rem] font-bold">{partes.hora}</span><span class="text-xs text-tinta-3">{partes.periodo}</span></span>
    <span class="truncate text-xs text-tinta-2">{fecha}</span>
  {/if}
</time>
