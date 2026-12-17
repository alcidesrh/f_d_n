<script lang="ts">
  import { onMount } from 'svelte'
  import { fechaDeHoy, partesHora } from '#lib/dominio/tiempo/guatemala.ts'

  /** La hora de Guatemala en la cabecera; cambia al empezar cada minuto. */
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

<time class="flex min-w-0 items-baseline gap-2 whitespace-nowrap" datetime={ahora.toISOString()} aria-live="off" title="Hora de Guatemala">
  <span class="letrero text-2xl font-bold">{partes.hora}</span>
  <span class="text-xs text-tinta-3">{partes.periodo}</span>
  <span class="hidden truncate text-sm text-tinta-2 xl:inline">{fecha}</span>
</time>
