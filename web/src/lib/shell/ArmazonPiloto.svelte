<script lang="ts">
  /**
   * El armazón de la app de pilotos (la que carga el APK `FDN-Piloto`):
   * cabecera corta y cuatro pestañas abajo. El piloto solo lee sus avisos,
   * reporta una afectación del bus, ve sus salidas y escribe por el chat.
   */
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import AvisoEntrante from '#lib/chat/AvisoEntrante.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import Insignia from '#lib/chat/Insignia.svelte'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { children } = $props()

  const PESTANAS = [
    { href: '/piloto', icono: 'notifications-outline', texto: 'Avisos' },
    { href: '/piloto/reportar', icono: 'report-outline', texto: 'Reportar' },
    { href: '/piloto/salidas', icono: 'calendar-month-outline', texto: 'Salidas' },
    { href: '/chat', icono: 'forum-outline', texto: 'Chat' },
  ]

  const ruta = $derived(page.url.pathname)
  const activa = (href: string) => (href === '/piloto' ? ruta === '/piloto' : ruta.startsWith(href))
  const insignia = (href: string) => (href === '/piloto' ? chat.noLeidosAvisos : href === '/chat' ? chat.noLeidosConversaciones : 0)
  const titulo = $derived(page.data.pantalla?.titulo ?? 'Pilotos')

  onMount(() => void chat.iniciar())
</script>

<div class="flex min-h-dvh flex-col">
  <header class="sticky top-0 z-30 border-b border-linea bg-anden/95 pt-[env(safe-area-inset-top)] backdrop-blur">
    <div class="mx-auto flex h-14 w-full max-w-xl items-center gap-3 px-4">
      <Icono nombre="directions-bus-outline" class="text-jade" />
      <h1 class="min-w-0 flex-1 truncate text-lg leading-tight font-semibold">{titulo}</h1>
      <button type="button" class="grid size-10 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cerrar sesión" title="Cerrar sesión" onclick={() => sesion.logout()}>
        <Icono nombre="logout" />
      </button>
    </div>
  </header>

  <main class="mx-auto flex w-full max-w-xl min-w-0 flex-1 flex-col px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">
    {@render children()}
  </main>
</div>

<nav class="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel pb-[env(safe-area-inset-bottom)]" aria-label="Secciones">
  <div class="mx-auto grid max-w-xl grid-cols-4">
    {#each PESTANAS as p (p.href)}
      {@const actual = activa(p.href)}
      <a href={p.href} class="flex h-16 flex-col items-center justify-center gap-1 text-xs {actual ? 'font-medium text-jade' : 'text-tinta-2'}" aria-current={actual ? 'page' : undefined}>
        <span class="relative"><Icono nombre={actual ? p.icono.replace('-outline', '') : p.icono} tam={22} /><Insignia n={insignia(p.href)} class="-top-1.5 -right-3" /></span>{p.texto}
      </a>
    {/each}
  </div>
</nav>

<AvisoEntrante />
