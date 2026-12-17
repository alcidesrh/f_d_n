<script lang="ts">
  import { onMount } from 'svelte'
  import type { HTMLAttributes } from 'svelte/elements'
  import { fechaDeHoy, partesHora } from '#lib/dominio/tiempo/guatemala.ts'

  /** La hora de Guatemala en la cabecera; cambia al empezar cada minuto. La fecha se ve en pantallas anchas. */
  let { class: clase = '', ...resto }: HTMLAttributes<HTMLElement> = $props()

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

<time class="flex items-baseline gap-1.5 whitespace-nowrap {clase}" datetime={ahora.toISOString()} title="Hora de Guatemala, {fecha}" {...resto}>
  <span class="letrero text-2xl font-bold">{partes.hora}</span>
  <span class="text-xs text-tinta-3">{partes.periodo}</span>
  <span class="ml-1 hidden text-sm text-tinta-2 2xl:inline">{fecha}</span>
</time>
