<script lang="ts">
  /**
   * Origen y destino (agrupados por departamento), invertirlos e ida y
   * vuelta. Edita `viaje.busqueda`; la página busca al cambiar algo.
   */
  import { onMount } from 'svelte'
  import * as api from '#lib/dominio/api.ts'
  import { diaISO, porDepartamento } from '#lib/dominio/modelo.ts'
  import type { Estacion } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import SelectorEstacion from './SelectorEstacion.svelte'
  import { viaje } from './viaje.svelte.ts'

  const lengua = usarIdioma()
  const b = viaje.busqueda
  let origenes = $state<Estacion[]>([])
  let destinos = $state<Estacion[]>([])
  let cargandoOrigenes = $state(true)
  let cargandoDestinos = $state(false)

  const gruposOrigen = $derived(porDepartamento(origenes, lengua.t('buscador.otros'), lengua.idioma))
  const gruposDestino = $derived(porDepartamento(destinos, lengua.t('buscador.otros'), lengua.idioma))

  onMount(async () => {
    // Lo guardado de otra visita que ya pasó se vuelve a elegir.
    const hoy = diaISO(new Date())
    if (b.fecha && b.fecha < hoy) b.fecha = null
    if (b.regreso && b.regreso < hoy) b.regreso = null
    try {
      origenes = await api.estaciones()
      viaje.recordarNombres(origenes)
      if (b.origen) await cargarDestinos(b.origen)
    } catch {
      origenes = []
    } finally {
      cargandoOrigenes = false
    }
  })

  async function cargarDestinos(origen: number | null) {
    if (!origen) return void (destinos = [])
    cargandoDestinos = true
    try {
      destinos = await api.destinos(origen)
      viaje.recordarNombres(destinos)
    } catch {
      destinos = []
    } finally {
      cargandoDestinos = false
    }
  }

  async function cambioOrigen(origen: number) {
    await cargarDestinos(origen)
    if (!destinos.some((d) => d.id === b.destino)) b.destino = null
  }

  async function invertir() {
    const [o, d] = [b.destino, b.origen]
    b.origen = o
    await cargarDestinos(o)
    b.destino = destinos.some((x) => x.id === d) ? d : null
  }
</script>

<div class="flex flex-col gap-3">
  <div class="relative grid grid-cols-1 divide-y divide-linea rounded-2xl border border-linea-2 bg-papel md:grid-cols-[1fr_1fr] md:divide-x md:divide-y-0">
    <div class="max-md:pr-12 md:pr-4">
    <SelectorEstacion
      bind:valor={b.origen}
      grupos={gruposOrigen}
      etiqueta={lengua.t('buscador.origen')}
      marcador={lengua.t('buscador.origenPlaceholder')}
      cargando={cargandoOrigenes}
      alElegir={cambioOrigen}
    />
    </div>
    <div class="max-md:pr-12 md:pl-4">
      <SelectorEstacion
        bind:valor={b.destino}
        grupos={gruposDestino}
        etiqueta={lengua.t('buscador.destino')}
        marcador={lengua.t('buscador.destinoPlaceholder')}
        vacio={lengua.t('buscador.sinDestinos')}
        cargando={cargandoDestinos}
        deshabilitado={!b.origen}
      />
    </div>
    <button
      type="button"
      class="absolute top-1/2 right-3 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-linea-2 bg-papel text-flota shadow-sm transition-transform hover:bg-cielo active:rotate-180 disabled:opacity-40 md:left-1/2 md:right-auto md:-translate-x-1/2"
      aria-label={lengua.t('buscador.invertir')}
      title={lengua.t('buscador.invertir')}
      disabled={!b.origen || !b.destino}
      onclick={invertir}
    >
      <Icono nombre="cambiar-v" tam={20} class="md:hidden" />
      <Icono nombre="cambiar" tam={20} class="max-md:hidden" />
    </button>
  </div>

  <button
    type="button"
    role="switch"
    aria-checked={b.idaVuelta}
    class="flex items-center gap-3 self-start rounded-full py-1 pr-2 text-sm font-medium"
    onclick={() => (b.idaVuelta = !b.idaVuelta)}
  >
    <span class="relative h-6 w-10 rounded-full transition-colors {b.idaVuelta ? 'bg-flota' : 'bg-linea-2'}">
      <span class="absolute top-0.5 left-0.5 size-5 rounded-full bg-papel shadow transition-transform {b.idaVuelta ? 'translate-x-4' : ''}"></span>
    </span>
    {lengua.t('buscador.idaVuelta')}
  </button>
</div>
