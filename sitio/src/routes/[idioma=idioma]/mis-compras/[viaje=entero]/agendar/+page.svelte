<script lang="ts">
  /**
   * Agendar un viaje pospuesto: por cada asiento pendiente, la nueva fecha,
   * salida y un asiento del mismo precio que pagó. Sin cobro: la factura y la
   * transacción no cambian. Puede agendar solo algunos; los demás esperan.
   */
  import { onMount } from 'svelte'
  import { page } from '$app/state'
  import * as api from '#lib/dominio/api.ts'
  import { guardarLlave, leerLlave } from '#lib/dominio/llave.ts'
  import { diaISO, fechaCorta, hora } from '#lib/dominio/modelo.ts'
  import { pedidoDeModificacion, tomadosEnModificacion, type AsientoDestino } from '#lib/dominio/modificacion.ts'
  import type { BoletoViaje, ViajeComprado } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Dialogo from '#lib/modificar/Dialogo.svelte'
  import SelectorAsientoViaje from '#lib/modificar/SelectorAsientoViaje.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const lengua = usarIdioma()
  const id = $derived(Number(page.params.viaje))
  const fechaHora = (iso: string) => `${fechaCorta(iso, lengua.region)}, ${hora(iso, lengua.region)}`

  let cargando = $state(true)
  let viaje = $state<ViajeComprado | null>(null)
  let error = $state('')
  let detalle = $state('')
  let enviando = $state(false)
  let listo = $state(false)
  /** Asiento elegido para cada boleto pendiente. */
  let elegidos = $state<Record<number, AsientoDestino>>({})
  const tomados = $derived(tomadosEnModificacion(Object.values(elegidos), []))
  const cuantos = $derived(Object.keys(elegidos).length)
  let boleto = $state<BoletoViaje | null>(null)
  let abierto = $state(false)
  let vuelta = $state(0)

  onMount(async () => {
    const llave = leerLlave()
    try {
      if (!llave) return
      const r = await api.misCompras(llave)
      guardarLlave(r.llave)
      const v = r.pendientes.find((x) => x.id === id) ?? null
      viaje = v?.agendable ? v : null
      if (v && !v.agendable) error = v.motivo ?? ''
    } catch (e) {
      if (e instanceof api.ErrorPublico && e.estado === 401) guardarLlave(null)
      error = lengua.error(e).titulo
    } finally {
      cargando = false
    }
  })

  function abrir(b: BoletoViaje) {
    boleto = b
    vuelta++
    abierto = true
  }

  function elegir(a: AsientoDestino) {
    if (!boleto) return
    elegidos[boleto.id] = a
    abierto = false
    error = ''
  }

  async function confirmar() {
    const llave = leerLlave()
    if (!llave || !viaje) return
    enviando = true
    error = ''
    detalle = ''
    try {
      await api.agendar(llave, viaje.id, pedidoDeModificacion(elegidos, []).cambios)
      listo = true
      scrollTo({ top: 0 })
    } catch (e) {
      const m = lengua.error(e)
      error = m.titulo
      detalle = m.detalle ?? ''
    } finally {
      enviando = false
    }
  }
</script>

<Cabeza pagina="misCompras" />

<div class="contenedor flex max-w-3xl flex-col gap-6 py-8 md:py-12">
  <a href={lengua.ruta('mis-compras')} class="btn btn-texto self-start"><Icono nombre="flecha-izq" tam={18} />{lengua.t('misCompras.titulo')}</a>

  {#if cargando}
    <div class="h-80 animate-pulse rounded-2xl bg-cielo" role="status" aria-label={lengua.t('comun.cargando')}></div>
  {:else if listo}
    <section class="boleto flex flex-col gap-4 p-6">
      <div class="flex items-start gap-4">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-peten-suave text-peten"><Icono nombre="bien" tam={26} /></span>
        <div>
          <h1 class="text-2xl font-bold text-flota">{lengua.t('agendar.listo')}</h1>
          <p class="mt-1 text-grava">{lengua.t('agendar.listoTexto')}</p>
        </div>
      </div>
      <a href={lengua.ruta('mis-compras')} class="btn btn-flota self-start">{lengua.t('modificar.verCompras')}</a>
    </section>
  {:else if !viaje}
    <section class="flex flex-col items-center gap-4 rounded-2xl bg-cielo px-6 py-10 text-center">
      <Icono nombre="alerta" tam={36} class="text-aviso" />
      <p class="font-medium">{error || lengua.t('agendar.noDisponible')}</p>
      <a href={lengua.ruta('mis-compras')} class="btn btn-flota">{lengua.t('misCompras.titulo')}</a>
    </section>
  {:else}
    <header class="flex flex-col gap-2">
      <h1 class="text-3xl font-bold text-flota">{lengua.t('agendar.titulo')}</h1>
      <p class="flex flex-wrap items-center gap-x-2 text-lg font-semibold">
        {viaje.origen}<Icono nombre="flecha-der" tam={18} class="text-grava" />{viaje.destino}
        <span class="text-sm font-normal text-grava">ID <span class="cifras">{viaje.codigoBarras}</span></span>
      </p>
      <p class="prosa text-grava">{lengua.t('agendar.texto')}</p>
    </header>

    <section class="flex flex-col gap-3" aria-labelledby="sus-asientos">
      <h2 id="sus-asientos" class="text-lg font-semibold">{lengua.t('modificar.susAsientos')}</h2>
      <ul class="flex flex-col gap-3">
        {#each viaje.boletos as b (b.id)}
          {@const nuevo = elegidos[b.id]}
          <li class="boleto flex flex-col gap-3 p-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5">
                <p class="flex flex-wrap items-baseline gap-x-2 font-semibold">
                  <span class="hora text-2xl text-flota">{b.asiento}</span>
                  <span>{lengua.t('modificar.clase', { clase: b.clase })}</span>
                  {#if b.precio}<span class="text-sm font-normal text-grava">{lengua.t('agendar.pagado', { precio: b.precio.texto })}</span>{/if}
                </p>
                <p class="text-sm text-grava" class:line-through={!!nuevo}>
                  {b.trayecto.origen.nombre} – {b.trayecto.destino.nombre}, {fechaHora(b.salida.salidaOrigen)}
                </p>
              </div>
              {#if b.agendable}
                <button type="button" class="btn {nuevo ? 'btn-linea' : 'btn-flota'}" disabled={enviando} onclick={() => abrir(b)}>
                  <Icono nombre={nuevo ? 'editar' : 'calendario'} tam={18} />{lengua.t(nuevo ? 'agendar.cambiar' : 'agendar.elegir')}
                </button>
              {/if}
            </div>
            {#if !b.agendable && b.motivo}<p class="text-xs text-grava">{b.motivo}</p>{/if}
            {#if nuevo}
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-peten-suave px-3 py-2">
                <div class="flex items-start gap-2">
                  <Icono nombre="flecha-der" tam={18} class="mt-0.5 text-peten" />
                  <div>
                    <p class="font-semibold">{lengua.t('pago.asiento', { numero: nuevo.numero })}, {lengua.t('modificar.clase', { clase: nuevo.clase })}</p>
                    <p class="text-sm">{nuevo.origen} – {nuevo.destino}, {fechaHora(nuevo.hora)}</p>
                  </div>
                </div>
                <button type="button" class="btn btn-texto" disabled={enviando} onclick={() => delete elegidos[b.id]}>{lengua.t('modificar.deshacer')}</button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    </section>

    {#if error}
      <div class="aviso aviso-error" role="alert">
        <p>{error}</p>
        {#if detalle}<p class="mt-1 text-sm opacity-90">{detalle}</p>{/if}
      </div>
    {/if}

    <button type="button" class="btn btn-compra self-start" disabled={!cuantos || enviando} onclick={confirmar}>
      <Icono nombre="bien" tam={18} />{enviando ? lengua.t('comun.cargando') : lengua.t('agendar.confirmar')}
    </button>
  {/if}
</div>

<Dialogo bind:abierto titulo={boleto ? lengua.t('agendar.elegirAsiento', { numero: boleto.asiento }) : ''}>
  {#if boleto}
    {#if boleto.precio}<p class="mb-3 text-sm text-grava">{lengua.t('agendar.mismoPrecio', { precio: boleto.precio.texto })}</p>{/if}
    {#key vuelta}
      <SelectorAsientoViaje
        origen={boleto.trayecto.origen.id}
        destino={boleto.trayecto.destino.id}
        dia={diaISO(new Date(boleto.salida.salidaOrigen))}
        {tomados}
        precio={boleto.precio?.centavos}
        alElegir={elegir}
      />
    {/key}
  {/if}
</Dialogo>
