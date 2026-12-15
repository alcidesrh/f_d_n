<script lang="ts">
  /** Cuando llega un correo y la persona está en otra pantalla, una tarjeta breve arriba que lo abre. */
  import { page } from '$app/state'
  import Icono from '#lib/ui/Icono.svelte'
  import { correo } from './estado.svelte.ts'

  let visible = $state<typeof correo.entrante>(null)
  let reloj: ReturnType<typeof setTimeout> | undefined

  $effect(() => {
    const e = correo.entrante
    if (!e || page.url.pathname.startsWith('/correo')) return
    visible = e
    clearTimeout(reloj)
    reloj = setTimeout(() => (visible = null), 6000)
  })
</script>

{#if visible}
  <div class="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-50 flex justify-center px-3" role="status">
    <div class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg border border-linea bg-papel p-3 shadow-xl">
      <a href="/correo/{visible.id}" class="flex min-w-0 flex-1 items-center gap-3" onclick={() => (visible = null)}>
        <span class="grid size-10 flex-none place-items-center rounded-full bg-jade-suave text-jade"><Icono nombre="mail-outline" /></span>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-semibold">{visible.de || 'Correo nuevo'}</span>
          <span class="block truncate text-sm text-tinta-2">{visible.asunto || '(sin asunto)'}</span>
        </span>
      </a>
      <button type="button" class="grid size-8 shrink-0 place-items-center rounded-md text-tinta-3 hover:bg-realce" aria-label="Cerrar el aviso" onclick={() => (visible = null)}>
        <Icono nombre="close" tam={18} />
      </button>
    </div>
  </div>
{/if}
