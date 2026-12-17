<script lang="ts">
  /**
   * El armazón de la app de agencias (la que carga el APK `FDN-Agencia`), el
   * «mostrador de bolsillo»: se vende de pie y con una mano. El saldo de la
   * agencia siempre arriba; durante una venta, debajo, en qué paso va; los
   * botones de seguir quedan abajo, al alcance del pulgar, sobre cuatro
   * pestañas. Sin menús: quien vende en una agencia solo vende, consulta sus
   * ventas y registra depósitos.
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
  import { conexion } from '#lib/pwa/telefono.svelte.ts'
  import { pasoDeVenta, pasosDeVenta } from '#lib/dominio/agencia/pasos.ts'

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

  /** En qué paso de la venta está, si está en una (con la salida ya elegida). */
  const pasos = $derived(pasosDeVenta(ventaAgencia.idaYVuelta))
  const paso = $derived(ventaAgencia.tramos.ida ? pasoDeVenta(ruta, page.url.searchParams.get('tramo'), ventaAgencia.idaYVuelta) : null)

  onMount(() => {
    conexion.iniciar()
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
    <div class="mx-auto flex h-16 w-full max-w-xl items-center gap-3 px-4">
      <div class="min-w-0 flex-1">
        <h1 class="truncate text-lg leading-tight font-semibold">{titulo}</h1>
        {#if agencia}<p class="truncate text-sm text-tinta-3">{agencia}</p>{/if}
      </div>
      {#if saldo}
        <a href="/agencia/deposito" class="flex h-12 flex-col items-end justify-center rounded-lg bg-asfalto px-3.5 leading-tight" aria-label="Saldo de la agencia: {saldo.texto}">
          <span class="text-xs text-sobre-asfalto-3">Saldo</span>
          <span class="letrero text-xl font-bold text-jade-asfalto tabular-nums">{saldo.texto}</span>
        </a>
      {/if}
      <button type="button" class="grid size-12 shrink-0 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Cerrar sesión" title="Cerrar sesión" onclick={() => sesion.logout()}>
        <Icono nombre="logout" />
      </button>
    </div>
    {#if paso !== null}
      <ol class="mx-auto grid w-full max-w-xl gap-1.5 px-4 pb-2.5" style:grid-template-columns="repeat({pasos.length}, minmax(0, 1fr))" aria-label="Pasos de la venta">
        {#each pasos as nombre, i (nombre)}
          <li class="flex flex-col gap-1" aria-current={i === paso ? 'step' : undefined}>
            <span class="h-1 rounded-full {i < paso ? 'bg-jade' : i === paso ? 'bg-asfalto' : 'bg-linea'}"></span>
            <span class="truncate text-xs {i === paso ? 'font-semibold text-tinta' : 'text-tinta-3'}">{nombre}</span>
          </li>
        {/each}
      </ol>
    {/if}
    {#if !conexion.enLinea}
      <div class="border-t border-linea bg-asfalto text-sobre-asfalto" role="status">
        <p class="mx-auto flex w-full max-w-xl items-center gap-2 px-4 py-2 text-sm"><Icono nombre="signal-disconnected" tam={18} class="text-ambar-asfalto" />Sin señal. Para vender hace falta conexión.</p>
      </div>
    {/if}
  </header>

  <main class="mx-auto flex w-full max-w-xl min-w-0 flex-1 flex-col px-4 pt-4 pb-[calc(5rem+env(safe-area-inset-bottom))]">
    {@render children()}
  </main>
</div>

<nav class="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel pb-[env(safe-area-inset-bottom)]" aria-label="Secciones">
  <div class="mx-auto grid max-w-xl grid-cols-4">
    {#each PESTANAS as p (p.href)}
      {@const actual = activa(p.href)}
      <a href={p.href} class="relative flex h-16 flex-col items-center justify-center gap-1 text-xs {actual ? 'font-semibold text-tinta' : 'text-tinta-2'}" aria-current={actual ? 'page' : undefined}>
        {#if actual}<span class="absolute inset-x-6 top-0 h-1 rounded-b-full bg-jade" aria-hidden="true"></span>{/if}
        <span class="relative"><Icono nombre={actual ? p.icono.replace('-outline', '') : p.icono} tam={24} class={actual ? 'text-jade' : ''} />{#if p.href === '/chat'}<Insignia n={chat.noLeidos} class="-top-1.5 -right-3" />{/if}</span>{p.texto}
      </a>
    {/each}
  </div>
</nav>

<AvisoEntrante />
