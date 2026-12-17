<script lang="ts">
  /**
   * Avatar del chat: la foto si hay, si no las iniciales sobre un tono estable
   * por id; campana para los avisos del sistema y personas para un grupo. Con
   * `enLinea` (true o false) lleva el punto de presencia.
   */
  import { iniciales, tono } from '#lib/dominio/chat/modelo.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { urlFoto } from './api.ts'

  let {
    id,
    nombre,
    grupo = false,
    sistema = false,
    foto = null,
    enLinea = null,
    tam = 'md',
  }: { id: number; nombre: string; grupo?: boolean; sistema?: boolean; foto?: string | null; enLinea?: boolean | null; tam?: 'sm' | 'md' | 'lg' | 'xl' } = $props()

  const src = $derived(urlFoto(foto))
  let fallo = $state(false)
  $effect(() => {
    void foto
    fallo = false
  })
  const medidas = { sm: 'size-8 text-xs', md: 'size-10 text-sm', lg: 'size-14 text-lg', xl: 'size-24 text-3xl' }
</script>

<span
  class="relative inline-grid flex-none place-items-center rounded-full font-semibold select-none {medidas[tam]} {sistema ? 'bg-asfalto text-anden' : 'avatar-tono'}"
  style:--tono={tono(id) * 45}
  aria-hidden="true">
  {#if src && !fallo}
    <img {src} alt="" class="size-full rounded-full object-cover" onerror={() => (fallo = true)} />
  {:else if sistema}
    <Icono nombre="notifications" tam={tam === 'xl' ? 40 : tam === 'lg' ? 26 : 20} />
  {:else if grupo}
    <Icono nombre="group" tam={tam === 'xl' ? 40 : tam === 'lg' ? 26 : 20} />
  {:else}
    {iniciales(nombre)}
  {/if}
  {#if enLinea !== null}
    <span class="absolute -right-0.5 -bottom-0.5 size-3 rounded-full border-2 border-papel {enLinea ? 'bg-jade' : 'bg-linea-2'}"></span>
  {/if}
</span>

<style>
  /* Tono generado por id (no es un color del tema): `light-dark()` sigue al
     esquema de la página. En oklch, todos los tonos se ven igual de claros. */
  .avatar-tono {
    color: light-dark(oklch(0.4 0.09 calc(var(--tono) * 1deg)), oklch(0.88 0.065 calc(var(--tono) * 1deg)));
    background: light-dark(oklch(0.93 0.035 calc(var(--tono) * 1deg)), oklch(0.33 0.045 calc(var(--tono) * 1deg)));
  }
</style>
