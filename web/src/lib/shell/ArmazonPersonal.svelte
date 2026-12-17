<script lang="ts">
  /**
   * El armazón de la app del personal: menú de la izquierda y administración
   * de la derecha (los que arma el backend), cada uno con textos, solo íconos
   * u oculto; una cabecera de una línea con la estación de trabajo, la
   * búsqueda de pantallas y la cuenta; en el teléfono, una barra abajo. En la
   * app del personal (el APK, que abre en el chat) esa barra pone el chat
   * primero: Mensajes, Avisos, Inicio y el menú completo.
   */
  import { apariencia } from '#lib/estado/apariencia.svelte.ts'
  import { afterNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import { http } from '#lib/api/http.ts'
  import PedirAutorizacion from '#lib/autorizacion/PedirAutorizacion.svelte'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { destinoDeItem, menus } from '#lib/estado/menus.svelte.ts'
  import { resolver, rutasParaSincronizar } from '#lib/pantallas.ts'
  import { clavesDeRuta } from '#lib/dominio/ayuda/reglas.ts'
  import Buscador from '#lib/shell/Buscador.svelte'
  import Cuenta from '#lib/shell/Cuenta.svelte'
  import Recorrido from '#lib/shell/Recorrido.svelte'
  import Reloj from '#lib/shell/Reloj.svelte'
  import EstacionDialogo from '#lib/shell/EstacionDialogo.svelte'
  import BarraLateral from '#lib/shell/BarraLateral.svelte'
  import GlifoPanel from '#lib/shell/GlifoPanel.svelte'
  import MenuSecciones from '#lib/shell/MenuSecciones.svelte'
  import { paneles } from '#lib/estado/paneles.svelte.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import { fade, fly } from 'svelte/transition'
  import { circOut } from 'svelte/easing'
  import { crecer, duracionPanel, PASO_PANEL } from '#lib/shell/movimiento.ts'
  import { duracion } from '#lib/shell/arbol.ts'
  import Suplantacion from '#lib/shell/Suplantacion.svelte'
  import AlertasDialogo from '#lib/afectacion/AlertasDialogo.svelte'
  import { alertasAfectacion } from '#lib/afectacion/alertas.svelte.ts'
  import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
  import { ATIENDE_AFECTACIONES } from '#lib/dominio/afectacion/alertas.ts'
  import Campana from '#lib/shell/Campana.svelte'
  import IndicadorSincronizacion from '#lib/shell/IndicadorSincronizacion.svelte'
  import BarraCarga from '#lib/shell/BarraCarga.svelte'
  import AvisoEntrante from '#lib/chat/AvisoEntrante.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { push } from '#lib/pwa/push.svelte.ts'
  import AvisoCorreo from '#lib/correo/AvisoCorreo.svelte'
  import { correo } from '#lib/correo/estado.svelte.ts'
  import { metadata } from '#lib/entidades/metadata.svelte.ts'
  import { detenerActividad, iniciarActividad, navegar as anotarNavegacion } from '#lib/actividad/captura.ts'
  import Insignia from '#lib/chat/Insignia.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { esAppNativa } from '#lib/pwa/nativo.ts'

  let { children } = $props()

  let buscando = $state(false)

  interface Acceso {
    href: string
    icono: string
    texto: string
    insignia?: number
    actual: boolean
  }
  const ruta = $derived(page.url.pathname)
  const rutaAvisos = $derived(chat.canalAvisos ? `/chat/${chat.canalAvisos}` : null)
  const enAvisos = $derived(rutaAvisos !== null && ruta === rutaAvisos)
  const accesos = $derived.by((): Acceso[] => {
    const inicio = { href: '/', icono: 'dashboard-outline', texto: 'Inicio', actual: ruta === '/' }
    if (esAppNativa()) {
      return [
        { href: '/chat', icono: 'chat-outline', texto: 'Mensajes', insignia: chat.noLeidosConversaciones, actual: ruta.startsWith('/chat') && !enAvisos },
        ...(rutaAvisos ? [{ href: rutaAvisos, icono: 'notifications-outline', texto: 'Avisos', insignia: chat.noLeidosAvisos, actual: enAvisos }] : []),
        inicio,
      ]
    }
    const venta = acceso.puede('venta.vender') ? { href: '/venta', icono: 'confirmation-number-outline', texto: 'Vender' } : { href: '/boletos', icono: 'receipt-outline', texto: 'Boletos' }
    return [inicio, { ...venta, actual: ruta.startsWith(venta.href) }, { href: '/chat', icono: 'chat-outline', texto: 'Mensajes', insignia: chat.noLeidos, actual: ruta.startsWith('/chat') }]
  })
  let menuAbierto = $state(false)

  const izquierda = $derived(menus.areas.sidebar_left)
  const derecha = $derived(menus.areas.sidebar_right)
  let seccionCajon = $state<number | null>(null)
  // Con otra cuenta (suplantar, volver), el modo de las barras es el de esa cuenta.
  $effect(() => {
    void sesion.user
    paneles.izquierda.cargar()
    paneles.derecha.cargar()
  })
  const cabecera = $derived(menus.areas.topbar_right.flatMap((m) => m.items).filter((i) => destinoDeItem(i)))
  const titulo = $derived(page.data.pantalla?.titulo ?? '')
  const estacion = $derived(acceso.estacionTrabajo)
  /** La ayuda de la pantalla actual (la clave más específica); desde la ayuda misma, todas las guías. */
  const destinoAyuda = $derived.by(() => {
    const actual = resolver(page.url.pathname)
    const clave = !actual || actual.pantalla.name === 'ayuda' ? null : clavesDeRuta(actual.pantalla.name, actual.params)[0]
    return clave ? `/ayuda?${new URLSearchParams({ pantalla: clave })}` : '/ayuda'
  })

  onMount(() => {
    void menus.cargar()
    void chat.iniciar().then(() => push.alEntrar())
    void apariencia.sincronizar()
    void correo.iniciar()
    metadata.iniciar()
    void iniciarActividad()
    void autorizaciones.cargarResumen()
    const quitarMenus = acceso.alCambiar(() => void menus.cargar())
    // Publica el catálogo de pantallas para que el backend sepa qué ítems de menú puede abrir cada uno.
    if (acceso.puede('config.editar')) void http.post('/vue-routes/sync', { routes: rutasParaSincronizar() }, { silent: true }).catch(() => {})
    if (sessionStorage.getItem('fdn:suplantacion-vencida')) {
      sessionStorage.removeItem('fdn:suplantacion-vencida')
      avisos.info('La suplantación terminó: volviste a tu cuenta.')
    }
    const alVolver = () => document.visibilityState === 'visible' && void acceso.cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      correo.detener()
      metadata.detener()
      detenerActividad()
      quitarMenus()
      document.removeEventListener('visibilitychange', alVolver)
    }
  })

  // Las alertas de afectaciones solo para quien las atiende; se detienen si pierde el acceso.
  const atiende = $derived(acceso.puede(ATIENDE_AFECTACIONES))
  $effect(() => {
    if (atiende) alertasAfectacion.iniciar()
    else alertasAfectacion.detener()
    return () => alertasAfectacion.detener()
  })
  // Un aviso del sistema nuevo puede ser una afectación recién reportada: no se espera la vuelta del minuto.
  let avisosVistos = 0
  $effect(() => {
    const n = chat.noLeidosAvisos
    if (n > avisosVistos && alertasAfectacion.activa) void alertasAfectacion.cargar()
    avisosVistos = n
  })

  afterNavigate(() => {
    menuAbierto = false
    anotarNavegacion(page.url.pathname, page.data.pantalla?.titulo)
  })

  function teclas(e: KeyboardEvent) {
    const escribiendo = e.target instanceof HTMLElement && e.target.closest('input, textarea, select, [contenteditable="true"]')
    if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !escribiendo)) {
      e.preventDefault()
      buscando = true
    }
  }
</script>

<svelte:window onkeydown={teclas} />

<BarraCarga />

<div class="flex min-h-dvh">
  <BarraLateral panel={paneles.izquierda} menus={izquierda} titulo="Menú principal" nombre="el menú">
    {#snippet marca(compacto: boolean)}
      <div class="flex min-w-0 items-center {compacto ? 'justify-center' : 'h-14 pr-2 pl-3.5'}">
        <Reloj {compacto} data-flip="marca" />
      </div>
    {/snippet}
    {#snippet vacio()}
      {#if menus.cargados}<p class="px-3 py-4 text-sm text-tinta-3">Tu menú está vacío. Pide a tu administrador que te asigne uno.</p>{/if}
    {/snippet}
  </BarraLateral>

  <div class="flex min-w-0 flex-1 flex-col">
    <Suplantacion />
    <header class="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-linea bg-cabecera/90 px-3 backdrop-blur sm:px-5">
      <button class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce lg:hidden" aria-label="Abrir el menú" onclick={() => (menuAbierto = true)}>
        <Icono nombre="menu" />
      </button>
      {#if paneles.izquierda.modo === 'cerrado'}
        <button
          class="hidden size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce lg:grid"
          title="Mostrar el menú"
          aria-label="Mostrar el menú"
          transition:crecer
          onclick={() => paneles.izquierda.volver()}>
          <GlifoPanel modo="abierto" lado="izquierda" />
        </button>
      {/if}
      <h1 class="sr-only">{titulo}</h1>
      <div class="min-w-0 flex-1"><Recorrido /></div>

      <IndicadorSincronizacion />

      {#if estacion && !acceso.datos?.agencia}
        <button
          class="hidden h-9 items-center gap-2 rounded-md border border-linea-2 bg-papel px-3 text-sm hover:bg-realce sm:inline-flex"
          disabled={acceso.estaciones.length < 2}
          title="Estación de trabajo"
          onclick={() => (acceso.eligiendoEstacion = true)}>
          <Icono nombre="storefront-outline" tam={18} class="text-jade" />
          {estacion.nombre}
        </button>
      {:else if acceso.datos?.agencia}
        <span class="hidden h-9 items-center gap-2 rounded-md border border-linea px-3 text-sm sm:inline-flex">
          <Icono nombre="store-outline" tam={18} class="text-canal-agencia" />{acceso.datos.agencia.nombre}
        </span>
      {/if}

      <button
        class="hidden h-9 w-56 items-center gap-2 rounded-md border border-linea-2 bg-papel px-3 text-sm text-tinta-3 hover:border-tinta-3 md:flex"
        onclick={() => (buscando = true)}>
        <Icono nombre="search" tam={18} />
        <span class="flex-1 text-left">Ir a una pantalla</span>
        <kbd class="text-xs">Ctrl K</kbd>
      </button>
      <button class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce md:hidden" aria-label="Ir a una pantalla" onclick={() => (buscando = true)}>
        <Icono nombre="search" />
      </button>

      {#each cabecera as item (item.id)}
        <a href={destinoDeItem(item)} class="hidden size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce sm:grid" title={item.label} aria-label={item.label}>
          <Icono nombre={item.icon ?? 'arrow-forward'} />
        </a>
      {/each}
      <a href="/chat" class="relative hidden size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce lg:grid" title="Mensajes" aria-label={chat.noLeidos ? `Mensajes, ${chat.noLeidos} sin leer` : 'Mensajes'}>
        <Icono nombre={page.url.pathname.startsWith('/chat') ? 'chat' : 'chat-outline'} />
        <Insignia n={chat.noLeidos} class="top-1 right-0.5" />
      </a>
      <a href="/correo" class="relative hidden size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce lg:grid" title="Correo" aria-label={correo.noLeidos ? `Correo, ${correo.noLeidos} sin leer` : 'Correo'}>
        <Icono nombre={page.url.pathname.startsWith('/correo') ? 'mail' : 'mail-outline'} />
        <Insignia n={correo.noLeidos} class="top-1 right-0.5" />
      </a>
      <Campana />
      <Cuenta ayuda={destinoAyuda} />
      {#if derecha.length && paneles.derecha.modo === 'cerrado'}
        <button
          class="hidden size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce lg:grid"
          title="Mostrar la administración"
          aria-label="Mostrar la administración"
          transition:crecer={{ lado: 'inicio' }}
          onclick={() => paneles.derecha.volver()}>
          <GlifoPanel modo="abierto" lado="derecha" />
        </button>
      {/if}
    </header>

    <main class="min-w-0 flex-1 pb-[calc(4rem+env(safe-area-inset-bottom))] lg:pb-0">
      {@render children()}
    </main>
  </div>

  {#if derecha.length}
    <BarraLateral panel={paneles.derecha} menus={derecha} titulo="Administración" nombre="la administración" />
  {/if}
</div>

<!-- Teléfono: lo de siempre a mano, el resto en el menú. -->
<nav class="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel pb-[env(safe-area-inset-bottom)] lg:hidden" aria-label="Accesos rápidos">
  <div class="grid" style:grid-template-columns="repeat({accesos.length + 1}, minmax(0, 1fr))">
    {#each accesos as a (a.href)}
      <a href={a.href} class="relative flex h-16 flex-col items-center justify-center gap-1 text-xs {a.actual ? 'font-semibold text-tinta' : 'text-tinta-2'}" aria-current={a.actual ? 'page' : undefined}>
        {#if a.actual}<span class="absolute inset-x-6 top-0 h-1 rounded-b-full bg-jade" aria-hidden="true"></span>{/if}
        <span class="relative"><Icono nombre={a.actual ? a.icono.replace('-outline', '') : a.icono} tam={22} class={a.actual ? 'text-jade' : ''} />{#if a.insignia}<Insignia n={a.insignia} class="-top-1.5 -right-3" />{/if}</span>{a.texto}
      </a>
    {/each}
    <button class="flex h-16 flex-col items-center justify-center gap-1 text-xs text-tinta-2" aria-haspopup="dialog" onclick={() => (menuAbierto = true)}>
      <Icono nombre="menu" tam={22} />Menú
    </button>
  </div>
</nav>

{#if menuAbierto}
  <div class="movimiento-panel fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menú">
    <button class="absolute inset-0 bg-asfalto/45" aria-label="Cerrar el menú" onclick={() => (menuAbierto = false)} transition:fade={{ duration: duracionPanel(200) }}></button>
    <div class="absolute inset-y-0 left-0 flex w-[min(20rem,86vw)] flex-col bg-barras shadow-2xl" transition:fly={{ x: '-100%', opacity: 1, duration: duracionPanel(PASO_PANEL), easing: circOut }}>
      <div class="flex h-14 items-center justify-between px-4">
        <span class="font-semibold">Fuentes del Norte</span>
        <button class="grid size-10 place-items-center rounded-md hover:bg-realce" aria-label="Cerrar el menú" onclick={() => (menuAbierto = false)}><Icono nombre="close" /></button>
      </div>
      <nav class="min-h-0 flex-1 overflow-y-auto px-2 pb-6">
        <MenuSecciones menus={[...izquierda, ...derecha]} bind:seccion={seccionCajon} alNavegar={() => (menuAbierto = false)} />
      </nav>
    </div>
  </div>
{/if}

<Buscador bind:abierto={buscando} />
<AvisoEntrante />
<AvisoCorreo />
<AlertasDialogo />
<EstacionDialogo />
<PedirAutorizacion />

<style>
  @keyframes -global-carga {
    from { transform: translateX(-100%); }
    to { transform: translateX(300%); }
  }
</style>
