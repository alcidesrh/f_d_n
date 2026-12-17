<script lang="ts">
  /**
   * Arriba de cada página: la marca (vuelve a comprar), los enlaces, el idioma
   * y, si hay asientos apartados, el atajo al pago. En pantallas angostas los
   * enlaces van en un panel lateral.
   */
  import { Dialog } from 'bits-ui'
  import { page } from '$app/state'
  import InstalarApp from '#lib/app/InstalarApp.svelte'
  import { carrito } from '#lib/compra/carrito.svelte.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { ENLACES } from './enlaces.ts'
  import Idiomas from './Idiomas.svelte'
  import Marca from './Marca.svelte'

  const lengua = usarIdioma()
  let menu = $state(false)
  const actual = (ruta: string) => page.url.pathname === lengua.ruta(ruta)
  const enPago = $derived(page.url.pathname.startsWith(lengua.ruta('pago')))
</script>

<header class="sticky top-0 z-30 border-b border-linea bg-cielo/90 backdrop-blur-md supports-[backdrop-filter]:bg-cielo/75">
  <div class="contenedor flex h-16 items-center justify-between gap-3">
    <a href={lengua.ruta()} class="no-underline" aria-label="Transportes Fuente del Norte, {lengua.t('nav.comprar')}">
      <Marca />
    </a>

    <nav aria-label={lengua.t('nav.menu')} class="hidden items-center gap-0.5 lg:flex">
      {#each ENLACES as e (e.ruta)}
        <a
          href={lengua.ruta(e.ruta)}
          class="rounded-lg px-3 py-2 text-sm font-medium whitespace-nowrap no-underline transition-colors hover:bg-flota-suave hover:text-flota"
          class:text-flota={actual(e.ruta)}
          class:text-grava={!actual(e.ruta)}
          aria-current={actual(e.ruta) ? 'page' : undefined}>{lengua.t(e.texto)}</a>
      {/each}
    </nav>

    <div class="flex items-center gap-1">
      {#if carrito.asientos > 0 && !enPago}
        <a href={lengua.ruta('pago')} class="btn btn-compra min-h-9 px-3 text-sm" aria-label={lengua.t('pago.titulo')}>
          <Icono nombre="asiento" tam={16} />{carrito.asientos}
        </a>
      {/if}
      <div class="hidden sm:block"><Idiomas /></div>
      <Dialog.Root bind:open={menu}>
        <Dialog.Trigger class="btn btn-texto lg:hidden" aria-label={lengua.t('nav.menu')}>
          <Icono nombre="menu" tam={24} />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay class="fixed inset-0 z-40 bg-flota/40 backdrop-blur-[2px]" />
          <Dialog.Content class="panel-lateral fixed inset-y-0 right-0 z-50 flex w-[min(22rem,88vw)] flex-col bg-papel p-5 shadow-2xl outline-none">
            <div class="flex items-center justify-between">
              <Dialog.Title class="text-lg font-bold text-flota">{lengua.t('nav.menu')}</Dialog.Title>
              <Dialog.Close class="btn btn-texto" aria-label={lengua.t('nav.cerrar')}><Icono nombre="cerrar" tam={22} /></Dialog.Close>
            </div>
            <nav class="mt-4 flex flex-col gap-0.5" aria-label={lengua.t('nav.menu')}>
              {#each ENLACES as e (e.ruta)}
                <a
                  href={lengua.ruta(e.ruta)}
                  onclick={() => (menu = false)}
                  class="flex items-center gap-3 rounded-xl px-3 py-3 text-base no-underline hover:bg-flota-suave"
                  class:font-semibold={actual(e.ruta)}
                  class:text-flota={actual(e.ruta)}
                  aria-current={actual(e.ruta) ? 'page' : undefined}>
                  <Icono nombre={e.icono} class="text-grava" />{lengua.t(e.texto)}
                </a>
              {/each}
            </nav>
            <div class="mt-auto flex flex-col gap-4">
              <InstalarApp donde="menu" alElegir={() => (menu = false)} />
              <div class="border-t border-linea pt-4 sm:hidden"><Idiomas /></div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  </div>
</header>

<style>
  :global(.panel-lateral[data-state='open']) {
    animation: entrar 260ms var(--ease-salida);
  }
  @keyframes entrar {
    from {
      transform: translateX(100%);
    }
  }
</style>
