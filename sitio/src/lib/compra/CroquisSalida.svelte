<script lang="ts">
  /**
   * El panel de una salida abierta: el croquis en vivo (Mercure: si otro
   * compra, se ve al momento y se quita de la elección lo que ya no está
   * libre), los asientos elegidos y, al lado, el recorrido del bus.
   */
  import * as api from '#lib/dominio/api.ts'
  import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
  import { estadoEnMapa, preciosDePlanta, quetzales, type AsientoElegido } from '#lib/dominio/modelo.ts'
  import { suscribir } from '#lib/dominio/tiempoReal.ts'
  import type { Salida, SalidaPublico } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Asientos from './Asientos.svelte'
  import { configuracion } from './catalogos.svelte.ts'
  import Recorrido from './Recorrido.svelte'
  import { viaje, type Sentido } from './viaje.svelte.ts'

  let { sentido, salida }: { sentido: Sentido; salida: Salida } = $props()
  const lengua = usarIdioma()
  let detalle = $state<SalidaPublico | null>(null)
  let error = $state('')
  let aviso = $state('')

  const mios = $derived(viaje.elegida[sentido]?.salida.id === salida.id ? viaje.elegida[sentido]!.asientos : [])
  const precios = $derived(new Map((detalle?.precios ?? []).map((p) => [p.clase, p.precio.centavos])))
  const estado = $derived(estadoEnMapa(detalle?.ocupacion ?? [], new Set(mios.map((a) => a.id)), new Set(precios.keys())))

  async function cargar() {
    try {
      const d = await api.salida(salida.id, salida.trayecto, null)
      detalle = d
      error = ''
      const quitados = viaje.depurar(sentido, d)
      if (quitados.length)
        aviso = quitados.length === 1 ? lengua.t('croquis.tomado', { numero: quitados[0] }) : lengua.t('croquis.tomados', { numeros: quitados.join(', ') })
    } catch (e) {
      error = lengua.error(e).titulo
    }
  }

  $effect(() => {
    // Una salida (y su suscripción) por panel; al cerrarlo o cambiar, se suelta.
    const clave = `${salida.id}-${salida.trayecto}`
    let vigente = true
    let desuscribir: (() => void) | null = null
    let pendiente: ReturnType<typeof setTimeout> | null = null
    detalle = null
    void clave
    void cargar().then(() => {
      if (!vigente || !detalle) return
      // Varios avisos seguidos (una venta de 5 asientos) recargan una sola vez.
      desuscribir = suscribir(detalle.topico, () => {
        if (pendiente) clearTimeout(pendiente)
        pendiente = setTimeout(() => void cargar(), 250)
      })
    })
    return () => {
      vigente = false
      desuscribir?.()
      if (pendiente) clearTimeout(pendiente)
    }
  })

  let version = viaje.version
  $effect(() => {
    if (viaje.version === version) return
    version = viaje.version
    void cargar()
  })

  function tocar(a: AsientoCroquis) {
    const centavos = precios.get(a.clase)
    if (a.id == null || centavos == null) return
    const elegido: AsientoElegido = { id: a.id, numero: a.numero, clase: a.clase, centavos }
    const lleno = viaje.tocar(sentido, salida, elegido)
    aviso = lleno ? lengua.t('croquis.maximo', { max: configuracion.maxAsientos }) : ''
  }

  function tituloPlanta(planta: number, plantas: number) {
    const centavos = detalle ? preciosDePlanta(detalle.croquis, planta, precios) : []
    const nombre = plantas > 1 ? lengua.t(planta === 1 ? 'croquis.plantaBaja' : 'croquis.plantaAlta') : lengua.t('croquis.plantaUnica')
    return centavos.length ? `${nombre} · ${centavos.map((c) => quetzales(c, lengua.region)).join(' / ')}` : nombre
  }
</script>

<div class="grid gap-6 p-4 md:grid-cols-[minmax(0,1fr)_15rem] md:p-6">
  <div class="flex min-w-0 flex-col gap-4">
    {#if error}
      <div class="aviso aviso-error flex items-center justify-between gap-3">
        <span>{error}</span>
        <button type="button" class="btn btn-texto" onclick={cargar}>{lengua.t('comun.reintentar')}</button>
      </div>
    {:else if !detalle}
      <div class="grid place-items-center py-10" role="status">
        <div class="h-64 w-48 animate-pulse rounded-[1.75rem] bg-linea"></div>
        <span class="sr-only">{lengua.t('croquis.cargando')}</span>
      </div>
    {:else}
      <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 text-sm">
        <p class="text-grava">{lengua.t('croquis.ayuda', { max: configuracion.maxAsientos })}</p>
        <span class="inline-flex items-center gap-1.5 text-xs font-medium text-peten">
          <span class="relative flex size-2"><span class="absolute inline-flex size-full animate-ping rounded-full bg-peten opacity-60 motion-reduce:hidden"></span><span class="relative inline-flex size-2 rounded-full bg-peten"></span></span>
          {lengua.t('croquis.enVivo')}
        </span>
      </div>
      <Asientos croquis={detalle.croquis} {estado} alTocar={tocar} {tituloPlanta} />
      <ul class="flex flex-wrap justify-center gap-x-5 gap-y-1 text-xs text-grava" aria-hidden="true">
        <li class="flex items-center gap-1.5"><span class="muestra"></span>{lengua.t('croquis.disponible')}</li>
        <li class="flex items-center gap-1.5"><span class="muestra muestra--elegido"></span>{lengua.t('croquis.seleccionado')}</li>
        <li class="flex items-center gap-1.5"><span class="muestra muestra--ocupado"></span>{lengua.t('croquis.ocupado')}</li>
      </ul>
    {/if}
    {#if aviso}
      <p class="aviso aviso-atencion" role="status">{aviso}</p>
    {/if}
    {#if mios.length}
      <div class="flex flex-wrap items-center gap-2" aria-live="polite">
        <span class="text-sm font-semibold">{lengua.t('croquis.elegidos')}</span>
        {#each mios as a (a.id)}
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-full bg-flota py-1 pr-1.5 pl-3 text-sm font-semibold text-papel"
            aria-label={lengua.t('croquis.quitar', { numero: a.numero })}
            onclick={() => viaje.tocar(sentido, salida, a)}
          >
            <span class="cifras">{a.numero}</span><Icono nombre="cerrar" tam={16} />
          </button>
        {/each}
      </div>
    {/if}
  </div>
  <aside class="md:border-l md:border-linea md:pl-6">
    <Recorrido s={salida} />
  </aside>
</div>

<style>
  .muestra {
    width: 0.875rem;
    height: 0.875rem;
    border: 1.5px solid var(--color-linea-2);
    border-top-width: 3px;
    border-radius: 0.25rem;
    background: var(--color-papel);
  }
  .muestra--elegido {
    border-color: var(--color-flota);
    background: var(--color-flota);
  }
  .muestra--ocupado {
    border-color: var(--color-linea);
    background: var(--color-linea);
  }
</style>
