<script lang="ts">
  /**
   * El armazón de la app de agencias (la que carga el APK `FDN-Agencia`):
   * cabecera corta con el saldo de la agencia y cuatro pestañas abajo. Sin
   * menús: quien vende en una agencia solo vende, consulta sus ventas y
   * registra depósitos.
   */
  import { apariencia } from '#lib/estado/apariencia.svelte.ts'
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import AvisoEntrante from '#lib/chat/AvisoEntrante.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { push } from '#lib/pwa/push.svelte.ts'
  import Insignia from '#lib/chat/Insignia.svelte'
  import { ventaAgencia } from '#lib/agencia/app/venta.svelte.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { children } = $props()

  const PESTANAS = [
    { href: '/agencia', icono: 'confirmation-number-outline', texto: 'Vender' },
    { href: '/agencia/ventas', icono: 'receipt-long-outline', texto: 'Ventas' },
    { href: '/agencia/deposito', icono: 'savings-outline', texto: 'Depósito' },
    { href: '/chat', icono: 'forum-outline', texto: 'Chat' },
  ]

  const ruta = $derived(page.url.pathname)
  /** «Vender» cubre todo el flujo de venta (`/agencia/...`) menos las otras pestañas. */
  const activa = (href: string) =>
    href === '/agencia' ? ruta.startsWith('/agencia') && !PESTANAS.some((p) => p.href !== '/agencia' && ruta.startsWith(p.href)) : ruta.startsWith(href)

  const titulo = $derived(page.data.pantalla?.titulo ?? 'Vender')
  const saldo = $derived(ventaAgencia.contexto?.agencia?.saldo ?? null)
  const agencia = $derived(ventaAgencia.contexto?.agencia?.nombre ?? acceso.datos?.agencia?.nombre ?? '')

  onMount(() => {
    void ventaAgencia.cargarContexto()
    void chat.iniciar().then(() => push.alEntrar())
    void apariencia.sincronizar()
    const alVolver = () => document.visibilityState === 'visible' && void ventaAgencia.cargarContexto()
    document.addEventListener('visibilitychange', alVolver)
    return () => document.removeEventListener('visibilitychange', alVolver)
  })
</script>

<div class="flex min-h-dvh flex-col">
  <header class="sticky top-0 z-30 border-b border-linea bg-cabecera/95 pt-[env(safe-area-inset-top)] backdrop-blur">
    <div class="mx-auto flex h-14 w-full max-w-xl items-center gap-3 px-4">
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-lg leading-tight font-semibold">{titulo}</h1>
        {#if agencia}<p class="truncate text-xs text-tinta-3">{agencia}</p>{/if}
      </div>
      {#if saldo}
        <a href="/agencia/deposito" class="flex flex-col items-end rounded-md bg-asfalto px-3 py-1 leading-tight" title="Saldo de la agencia">
          <span class="text-[0.7rem] text-sobre-asfalto/70">Saldo</span>
          <span class="letrero text-base font-bold text-jade-asfalto tabular-nums">{saldo.texto}</span>
        </a>
      {/if}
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
        <span class="relative"><Icono nombre={actual ? p.icono.replace('-outline', '') : p.icono} tam={22} />{#if p.href === '/chat'}<Insignia n={chat.noLeidos} class="-top-1.5 -right-3" />{/if}</span>{p.texto}
      </a>
    {/each}
  </div>
</nav>

<AvisoEntrante />
