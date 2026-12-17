<script lang="ts">
  /**
   * Resultado de la compra. Si se completó: el boleto de cada viaje, la
   * descarga del PDF (una vez, sola) y cómo posponer o cambiar la fecha. Si
   * no: el motivo y cómo seguir. Este navegador queda con la llave de
   * «Mis compras».
   */
  import { onMount } from 'svelte'
  import { page } from '$app/state'
  import { carrito } from '#lib/compra/carrito.svelte.ts'
  import HoraSubida from '#lib/compra/HoraSubida.svelte'
  import * as api from '#lib/dominio/api.ts'
  import { guardarLlave } from '#lib/dominio/llave.ts'
  import type { Compra, Importe } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const lengua = usarIdioma()
  const token = $derived(page.params.token ?? '')
  let compras = $state<Compra[]>([])
  let cobrado = $state<(Importe & { tasa: string }) | null>(null)
  let mensaje = $state('')
  let cargando = $state(true)
  let descargado = $state(false)

  onMount(async () => {
    mensaje = new URLSearchParams(location.search).get('error') ?? ''
    try {
      const r = await api.compra(token)
      if (r.estado === 'completado' && r.compras?.length) {
        compras = r.compras
        cobrado = r.cobrado ?? null
        if (r.llave) guardarLlave(r.llave)
        if (carrito.token === token) carrito.olvidar()
        descargarUnaVez()
      } else {
        mensaje ||= r.mensaje ?? ''
        await carrito.refrescar()
      }
    } catch (e) {
      mensaje ||= lengua.error(e).titulo
    } finally {
      cargando = false
    }
  })

  /** Descarga el PDF la primera vez que se ve la compra en esta pestaña. */
  function descargarUnaVez() {
    const clave = `fdn.descargado.${token}`
    try {
      if (sessionStorage.getItem(clave)) return
      sessionStorage.setItem(clave, '1')
    } catch {
      // sin almacenamiento: se descarga igual
    }
    const a = document.createElement('a')
    a.href = api.urlBoletoPdf(token)
    a.download = `boleto_${compras[0]?.codigoBarras ?? ''}.pdf`
    document.body.append(a)
    a.click()
    a.remove()
    descargado = true
  }

  const [antesEmail, despuesEmail] = $derived(lengua.t('compra.enviado').split('{email}'))
</script>

<Cabeza pagina="compra" />

<div class="contenedor flex max-w-3xl flex-col gap-8 py-8 md:py-12">
  {#if cargando}
    <div class="h-80 animate-pulse rounded-2xl bg-cielo" aria-busy="true"></div>
  {:else if compras.length}
    <header class="flex items-start gap-4">
      <span class="grid size-12 shrink-0 place-items-center rounded-full bg-peten-suave text-peten"><Icono nombre="bien" tam={28} /></span>
      <div>
        <h1 class="text-3xl font-bold tracking-tight text-flota">{lengua.t('compra.listo')}</h1>
        <p class="mt-1 text-tinta">{antesEmail}<b>{compras[0]?.cliente?.email}</b>{despuesEmail}</p>
        {#if descargado}<p class="mt-1 flex items-center gap-1.5 text-sm text-peten"><Icono nombre="descargar" tam={16} />{lengua.t('compra.descargando')}</p>{/if}
      </div>
    </header>

    <ol class="flex flex-col gap-4">
      {#each compras as c (c.id)}
        <li class="boleto grid overflow-hidden sm:grid-cols-[minmax(0,1fr)_11rem]">
          <div class="flex flex-col gap-3 p-5 md:p-6">
            <p class="flex flex-wrap items-center gap-x-2 text-lg font-bold text-flota">
              <span>{c.origen?.nombre}</span><Icono nombre="flecha-der" tam={18} class="text-grava" /><span>{c.destino?.nombre}</span>
            </p>
            {#if c.salida}<p class="text-tinta"><HoraSubida s={c.salida} /></p>{/if}
            <p class="text-sm text-grava">
              {lengua.t('compra.asientos')}:
              <span class="cifras font-semibold text-tinta">{c.boletos.map((b) => b.asiento).join(', ')}</span>
            </p>
          </div>
          <div class="talon flex flex-col justify-between gap-3 p-5 md:p-6">
            <div>
              <p class="text-xs text-grava">ID</p>
              <p class="hora text-2xl text-flota">{c.codigoBarras}</p>
            </div>
            <div>
              <p class="text-xs text-grava">{lengua.t('compra.total')}</p>
              <p class="cifras font-bold">{c.total.texto}</p>
            </div>
          </div>
        </li>
      {/each}
    </ol>

    <div class="flex flex-col gap-3 sm:flex-row">
      <a href={api.urlBoletoPdf(token)} download class="btn btn-flota"><Icono nombre="descargar" tam={20} />{lengua.t('compra.descargar')}</a>
      <a href={api.urlBoletoPdf(token, true)} target="_blank" rel="noopener" class="btn btn-linea"><Icono nombre="abrir" tam={20} />{lengua.t('compra.ver')}</a>
    </div>

    {#if cobrado}
      <p class="aviso aviso-info">{lengua.t('compra.cobradoDolares', { monto: cobrado.texto, tasa: Number(cobrado.tasa).toFixed(2) })}</p>
    {/if}

    <section class="flex gap-4 border-t border-dashed border-linea-2 pt-6">
      <Icono nombre="calendario" tam={24} class="mt-0.5 shrink-0 text-flota" />
      <div class="flex flex-col gap-2 text-sm">
        <h2 class="text-base font-semibold text-flota">{lengua.t('compra.posponerTitulo')}</h2>
        <p>{lengua.t('compra.posponerTexto')}</p>
        <p class="font-medium">{lengua.t('compra.posponerId', { ids: compras.map((c) => `ID ${c.codigoBarras}`).join(', ') })}</p>
        <p class="text-grava">{lengua.t('compra.sinReembolso')}</p>
      </div>
    </section>

    <div class="flex flex-wrap gap-x-6 gap-y-2">
      <a href={lengua.ruta('mis-compras')} class="btn-texto"><Icono nombre="recibo" tam={18} />{lengua.t('nav.misCompras')}</a>
      <a href={lengua.ruta()} class="btn-texto"><Icono nombre="boleto" tam={18} />{lengua.t('compra.otra')}</a>
    </div>
  {:else}
    <section class="boleto flex flex-col gap-5 p-6 md:p-8">
      <div class="flex items-start gap-4">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-aviso-suave text-aviso"><Icono nombre="alerta" tam={26} /></span>
        <div>
          <h1 class="text-2xl font-bold text-flota">{lengua.t('compra.fallo')}</h1>
          <p class="mt-1">{mensaje || lengua.t('compra.falloTexto')}</p>
        </div>
      </div>
      <div class="flex flex-col gap-3 sm:flex-row">
        {#if !carrito.vacio}<a href={lengua.ruta('pago')} class="btn btn-flota">{lengua.t('compra.reintentar')}</a>{/if}
        <a href={lengua.ruta()} class="btn btn-linea">{lengua.t('compra.buscarOtra')}</a>
      </div>
    </section>
  {/if}
</div>

<style>
  .talon {
    border-top: 2px dashed var(--color-linea-2);
    background: var(--color-cielo);
  }
  @media (width >= 40rem) {
    .talon {
      border-top: 0;
      border-left: 2px dashed var(--color-linea-2);
    }
  }
</style>
