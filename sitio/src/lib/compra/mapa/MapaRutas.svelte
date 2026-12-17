<script lang="ts">
  /**
   * El mapa de rutas (ADR-055), lo único que se mueve solo en la página: sin
   * búsqueda, las rutas con salidas hoy se dibujan una por una; con origen,
   * las que salen de ahí; con origen y destino, el trayecto y sus paradas.
   * Aquí solo lo liviano: el alto reservado y cuándo cargar. MapLibre y el
   * mapa base van en `Lienzo`, que se pide cuando el mapa se acerca a la
   * pantalla y el navegador está libre (con «ahorro de datos», al pedirlo).
   */
  import { onMount } from 'svelte'
  import * as api from '#lib/dominio/api.ts'
  import { vista, type DatosMapa } from '#lib/dominio/mapaRutas.ts'
  import { nombreCorto } from '#lib/dominio/recorrido.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { viaje } from '../viaje.svelte.ts'

  let { class: clase = '' }: { class?: string } = $props()
  const lengua = usarIdioma()
  const b = viaje.busqueda
  let caja = $state<HTMLElement | null>(null)
  let datos = $state.raw<DatosMapa | null>(null)
  let lienzo = $state<Promise<typeof import('./Lienzo.svelte')> | null>(null)
  let esperaClic = $state(false)
  let fallo = $state(false)

  const actual = $derived(datos ? vista(datos, b.origen, b.destino) : null)
  const nombre = (id: number | null) => nombreCorto(datos?.enclaves.find((e) => e.id === id)?.nombre ?? '')
  const titulo = $derived(
    b.origen && b.destino ? '' : b.origen ? lengua.t('mapa.desde', { origen: nombre(b.origen) }) : actual?.hoy ? lengua.t('mapa.hoy') : lengua.t('mapa.cobertura'),
  )

  let pedido = false
  async function cargar() {
    if (pedido) return
    pedido = true
    esperaClic = false
    const chunk = import('./Lienzo.svelte')
    try {
      const d = await api.rutas()
      if (!d.rutas.length) return void (fallo = true)
      datos = d
      lienzo = chunk
    } catch {
      fallo = true
    }
  }

  onMount(() => {
    const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conexion?.saveData) return void (esperaClic = true)
    const enCuantoPueda = () =>
      typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(() => void cargar(), { timeout: 2000 }) : setTimeout(() => void cargar(), 200)
    if (!('IntersectionObserver' in window) || !caja) return void enCuantoPueda()
    const observador = new IntersectionObserver(
      (entradas) => {
        if (!entradas.some((e) => e.isIntersecting)) return
        observador.disconnect()
        enCuantoPueda()
      },
      { rootMargin: '300px' },
    )
    observador.observe(caja)
    return () => observador.disconnect()
  })
</script>

{#if !fallo}
  <div class="flex flex-col gap-2 {clase}">
    <div bind:this={caja} class="mapa-rutas relative overflow-hidden rounded-boleto" role="region" aria-label={lengua.t('mapa.titulo')}>
      {#if lienzo && actual}
        {#await lienzo then m}
          <m.default vista={actual} />
        {/await}
      {:else if esperaClic}
        <button type="button" class="btn btn-linea absolute top-1/2 left-1/2 -translate-1/2 bg-papel" onclick={cargar}>
          <Icono nombre="ruta" tam={18} />{lengua.t('mapa.ver')}
        </button>
      {/if}
      {#if actual && titulo}
        <p class="pointer-events-none absolute top-3 right-3 rounded-full bg-papel/90 px-3 py-1 text-xs font-semibold text-flota shadow-sm">{titulo}</p>
      {/if}
    </div>
    {#if actual?.sinRutas}
      <p class="aviso aviso-info text-sm">{lengua.t('mapa.sinRutas', { origen: nombre(b.origen), destino: nombre(b.destino) })}</p>
    {/if}
  </div>
{/if}

<style>
  .mapa-rutas {
    height: 100%;
    min-height: 16rem;
    /* El color de la tierra del mapa base mientras carga. */
    background: oklch(0.96 0.008 95);
  }
</style>
