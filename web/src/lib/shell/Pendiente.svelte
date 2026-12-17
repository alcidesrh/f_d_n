<script lang="ts">
  /** Pantallas que todavía no se pasaron a este frontend, y direcciones que no existen. */
  import { page } from '$app/state'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const pantalla = $derived(page.data.pantalla)
</script>

<section class="mx-auto flex max-w-xl flex-col items-start gap-4 px-6 py-16">
  {#if pantalla}
    <Icono nombre={pantalla.icono ?? 'construction'} tam={36} class="text-ambar" />
    <h2 class="text-2xl font-semibold">{pantalla.titulo} llega en otra entrega</h2>
    <p class="text-tinta-2">Esta pantalla todavía funciona en la versión actual del sistema. Mientras tanto, desde aquí puedes vender, consultar boletos y ver el tablero.</p>
  {:else}
    <Icono nombre="search-off" tam={36} class="text-tinta-3" />
    <h2 class="text-2xl font-semibold">Esta dirección no existe</h2>
    <p class="text-tinta-2">Revisa el enlace o busca la pantalla con Ctrl K.</p>
  {/if}
  <Boton href="/" icono="arrow-back">Ir al inicio</Boton>
</section>
