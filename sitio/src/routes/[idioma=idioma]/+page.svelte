<script lang="ts">
  /**
   * Inicio = compra. Arriba, sobre el azul de la flota, el buscador y el mapa
   * de rutas (lo único que se mueve en la página). Con origen y destino, debajo
   * van las salidas de cada sentido con su tira de fechas; cada salida se abre
   * con su croquis en vivo. «Pagar asientos» aparta todo junto y lleva al pago;
   * si otro tomó algún asiento mientras elegía, se avisa aquí y se quitan.
   * La búsqueda queda en la URL (`?o=&d=&f=&r=`) para compartirla o volver.
   *
   * La página se prerenderiza: lo que depende de la pestaña (búsqueda guardada,
   * URL, carrito) se dibuja solo después de montar, para no chocar con el HTML.
   */
  import { onMount, tick } from 'svelte'
  import { goto, replaceState } from '$app/navigation'
  import BarraCompra from '#lib/compra/BarraCompra.svelte'
  import Buscador from '#lib/compra/Buscador.svelte'
  import { carrito } from '#lib/compra/carrito.svelte.ts'
  import { configuracion } from '#lib/compra/catalogos.svelte.ts'
  import ListaSalidas from '#lib/compra/ListaSalidas.svelte'
  import MapaRutas from '#lib/compra/mapa/MapaRutas.svelte'
  import ProximosViajes from '#lib/compra/ProximosViajes.svelte'
  import { viaje } from '#lib/compra/viaje.svelte.ts'
  import { ErrorPublico } from '#lib/dominio/api.ts'
  import type { Conflicto } from '#lib/dominio/tipos.ts'
  import { contenido } from '#lib/i18n/contenido/index.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import type { NombreIcono } from '#lib/ui/iconos.ts'

  const lengua = usarIdioma()
  let montado = $state(false)
  let aviso = $state('')
  let error = $state<{ titulo: string; detalle?: string | null } | null>(null)

  const comprando = $derived(montado && !!viaje.busqueda.origen && !!viaje.busqueda.destino)
  const servicios = $derived(contenido(lengua.idioma).servicios.lista.slice(0, 4))
  const BENEFICIOS: Array<{ icono: NombreIcono; clave: 'asiento' | 'pago' | 'boleto' }> = [
    { icono: 'asiento', clave: 'asiento' },
    { icono: 'escudo', clave: 'pago' },
    { icono: 'boleto', clave: 'boleto' },
  ]

  /** URL → búsqueda, al entrar con un enlace compartido o al volver. */
  function desdeUrl() {
    const q = new URLSearchParams(location.search)
    if (!q.has('o') && !q.has('d')) return
    const n = (v: string | null) => (Number(v) > 0 ? Number(v) : null)
    const dia = (v: string | null) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null)
    Object.assign(viaje.busqueda, {
      origen: n(q.get('o')),
      destino: n(q.get('d')),
      fecha: dia(q.get('f')) ?? viaje.busqueda.fecha,
      idaVuelta: q.has('r'),
      regreso: dia(q.get('r')),
    })
  }

  onMount(() => {
    desdeUrl()
    montado = true
    void configuracion.cargar()
    // Volvió del pago con los asientos aún apartados: se sueltan mientras edita.
    void carrito.refrescar().then(() => (carrito.vacio ? undefined : carrito.vaciar()))
  })

  // Búsqueda → URL (sin una entrada de historial por cambio) y salidas, con un respiro.
  let espera: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    if (!montado) return
    const b = viaje.busqueda
    const q = new URLSearchParams()
    if (b.origen && b.destino) {
      q.set('o', String(b.origen))
      q.set('d', String(b.destino))
      if (b.fecha) q.set('f', b.fecha)
      if (b.idaVuelta) q.set('r', b.regreso ?? '')
    }
    const busqueda = q.size ? `?${q}` : ''
    if (busqueda !== location.search) replaceState(`${location.pathname}${busqueda}${location.hash}`, {})
    clearTimeout(espera)
    espera = setTimeout(() => void viaje.buscar(), 150)
    return () => clearTimeout(espera)
  })

  // La búsqueda y lo elegido quedan en la pestaña (al volver del pago siguen ahí).
  $effect(() => {
    if (!montado) return
    JSON.stringify([viaje.busqueda, viaje.elegida])
    viaje.guardar()
  })

  /** Empieza de nuevo: limpia la búsqueda y la elección, y suelta lo apartado. */
  async function cancelar() {
    aviso = ''
    error = null
    viaje.cancelar()
    await carrito.vaciar()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  async function pagar() {
    aviso = ''
    error = null
    try {
      await carrito.reservar(viaje.pedido())
      await goto(lengua.ruta('pago'))
    } catch (e) {
      if (e instanceof ErrorPublico && e.codigo === 'asientos_no_disponibles' && Array.isArray(e.detalle?.viajes)) {
        const conflictos = e.detalle.viajes as Conflicto[]
        viaje.quitarConflictos(conflictos)
        const lista = conflictos.map((c) => `${lengua.t(`salidas.${viaje.sentidos[c.viaje] ?? 'ida'}`)}: ${c.numeros.join(', ')}`).join('; ')
        aviso = lengua.t('barra.conflicto', { lista })
        await tick()
        document.getElementById('avisos')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
        return
      }
      error = lengua.error(e, { max: configuracion.maxAsientos })
      if (e instanceof ErrorPublico) void viaje.buscar()
    }
  }
</script>

<Cabeza pagina="inicio" indexable />

<div class:pb-36={comprando && viaje.completa}>
  <section class="portada text-papel">
    <div class="contenedor grid gap-6 pb-8 pt-6 md:pt-10 lg:grid-cols-[minmax(0,27rem)_minmax(0,1fr)] lg:gap-10 lg:pb-12">
      <div class="flex flex-col gap-5">
        <div class:max-md:hidden={comprando}>
          <h1 class="titulo-portada">{lengua.t('inicio.titulo')}</h1>
          <p class="mt-3 max-w-md text-papel/75 md:text-lg">{lengua.t('inicio.subtitulo')}</p>
        </div>
        <div class="rounded-2xl bg-papel p-3 text-tinta shadow-[0_24px_50px_-24px_oklch(0.15_0.05_258/0.7)] md:p-4">
          <Buscador />
        </div>
        {#if configuracion.valor && !configuracion.valor.ventaEnLinea}
          <p class="aviso aviso-atencion">{lengua.t('barra.ventaSuspendida')}</p>
        {/if}
      </div>
      <MapaRutas class="h-60 rounded-2xl ring-1 ring-papel/15 md:h-80 lg:h-auto lg:min-h-[30rem]" />
    </div>
  </section>

  {#if comprando}
    <div class="contenedor mt-6 flex flex-col gap-10 md:mt-10">
      {#if aviso || error}
        <div id="avisos" class="flex flex-col gap-3" aria-live="polite">
          {#if aviso}
            <div class="aviso aviso-atencion flex items-start gap-3">
              <p class="flex-1">{aviso}</p>
              <button type="button" class="btn-texto -m-1 p-1" aria-label={lengua.t('comun.cerrar')} onclick={() => (aviso = '')}><Icono nombre="cerrar" tam={18} /></button>
            </div>
          {/if}
          {#if error}
            <div class="aviso aviso-error flex items-start gap-3">
              <div class="flex-1">
                <p class="font-semibold">{error.titulo}</p>
                {#if error.detalle}<p class="mt-1 text-sm">{error.detalle}</p>{/if}
              </div>
              <button type="button" class="btn-texto -m-1 p-1" aria-label={lengua.t('comun.cerrar')} onclick={() => (error = null)}><Icono nombre="cerrar" tam={18} /></button>
            </div>
          {/if}
        </div>
      {/if}
      {#each viaje.sentidos as s, i (s)}
        <ListaSalidas sentido={s} paso={viaje.sentidos.length > 1 ? i + 1 : undefined} />
      {/each}
    </div>
  {:else}
    {#if montado}<ProximosViajes />{/if}

    <section class="contenedor mt-12 grid gap-8 md:mt-16 md:grid-cols-3">
      {#each BENEFICIOS as b (b.clave)}
        <div class="flex gap-4">
          <span class="grid size-11 shrink-0 place-items-center rounded-full bg-flota-suave text-flota"><Icono nombre={b.icono} tam={22} /></span>
          <div>
            <h2 class="font-semibold text-flota">{lengua.t(`inicio.beneficios.${b.clave}Titulo`)}</h2>
            <p class="mt-1 text-sm text-grava">{lengua.t(`inicio.beneficios.${b.clave}Texto`)}</p>
          </div>
        </div>
      {/each}
    </section>

    <section class="contenedor mt-14 md:mt-20">
      <div class="perforacion mb-8"></div>
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 class="text-2xl font-bold tracking-tight text-flota md:text-3xl">{lengua.t('inicio.serviciosTitulo')}</h2>
          <p class="mt-2 max-w-xl text-grava">{lengua.t('inicio.experiencia')}</p>
        </div>
        <a href={lengua.ruta('servicios')} class="btn btn-linea">{lengua.t('inicio.verServicios')}</a>
      </div>
      <ul class="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {#each servicios as s (s.id)}
          <li>
            <a href="{lengua.ruta('servicios')}#{s.id}" class="servicio">
              <span class="font-semibold text-flota">{s.nombre}</span>
              <span class="text-sm text-grava">{s.resumen}</span>
            </a>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>

{#if comprando && viaje.completa}
  <BarraCompra ocupado={carrito.ocupado} alPagar={pagar} alCancelar={cancelar} />
{/if}

<style>
  .portada {
    background:
      radial-gradient(60rem 30rem at 100% 0%, oklch(0.38 0.1 258 / 0.9), transparent 60%),
      var(--color-flota);
  }
  .titulo-portada {
    font-size: clamp(2rem, 1.3rem + 2.6vw, 3.25rem);
    line-height: 1.04;
    font-weight: 700;
    letter-spacing: -0.025em;
    font-stretch: 92%;
    text-wrap: balance;
  }
  .servicio {
    display: flex;
    height: 100%;
    flex-direction: column;
    gap: 0.25rem;
    padding: 1rem 1.125rem;
    border-radius: 0.875rem;
    border: 1px solid var(--color-linea);
    background: var(--color-papel);
  }
  .servicio:hover {
    border-color: var(--color-flota-2);
  }
</style>
