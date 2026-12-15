<script lang="ts">
  /**
   * Cuando llega un mensaje y la persona está en otra pantalla, una tarjeta
   * breve arriba que abre la conversación. En el chat no hace falta: la
   * bandeja ya lo muestra.
   */
  import { page } from '$app/state'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import Avatar from '#lib/chat/Avatar.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  let visible = $state<typeof chat.entrante>(null)
  let reloj: ReturnType<typeof setTimeout> | undefined

  $effect(() => {
    const e = chat.entrante
    if (!e || page.url.pathname.startsWith('/chat')) return
    visible = e
    clearTimeout(reloj)
    reloj = setTimeout(() => (visible = null), 6000)
  })

  const canal = $derived(visible ? chat.canales.find((c) => c.id === visible?.canal) : undefined)
</script>

{#if visible}
  <div class="pointer-events-none fixed inset-x-0 top-[calc(4rem+env(safe-area-inset-top))] z-50 flex justify-center px-3" role="status">
    <div class="pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-lg border border-linea bg-papel p-3 shadow-xl">
      <a href="/chat/{visible.canal}" class="flex min-w-0 flex-1 items-center gap-3" onclick={() => (visible = null)}>
        <Avatar id={canal?.id ?? visible.canal} nombre={canal?.nombre ?? visible.autor?.nombre ?? 'Mensaje'} grupo={canal?.tipo === 'grupo'} sistema={canal?.tipo === 'sistema'} foto={canal?.foto ?? canal?.contacto?.foto} />
        <span class="min-w-0 flex-1">
          <span class="block truncate text-sm font-semibold">{canal?.tipo === 'grupo' ? `${visible.autor?.nombre ?? ''} en ${canal.nombre}` : (visible.autor?.nombre ?? canal?.nombre ?? 'Mensaje nuevo')}</span>
          <span class="block truncate text-sm text-tinta-2">{visible.extracto}</span>
        </span>
      </a>
      <button type="button" class="grid size-8 shrink-0 place-items-center rounded-md text-tinta-3 hover:bg-realce" aria-label="Cerrar el aviso" onclick={() => (visible = null)}>
        <Icono nombre="close" tam={18} />
      </button>
    </div>
  </div>
{/if}
