<script lang="ts">
  /**
   * Mis compras. Sin llave: entrar con el correo y el ID del boleto, o pedir
   * el enlace al correo. Con llave: los viajes por agendar (pospuestos), los
   * próximos (modificar, posponer, boleto) y los pasados (factura). El enlace
   * del correo trae `?llave=`: pasa al navegador y sale de la URL.
   */
  import { Dialog } from 'bits-ui'
  import { onMount } from 'svelte'
  import { replaceState } from '$app/navigation'
  import HoraSubida from '#lib/compra/HoraSubida.svelte'
  import * as api from '#lib/dominio/api.ts'
  import { guardarLlave, leerLlave } from '#lib/dominio/llave.ts'
  import { fechaCorta, hora } from '#lib/dominio/modelo.ts'
  import type { MisCompras, ViajeComprado } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import type { NombreIcono } from '#lib/ui/iconos.ts'

  const lengua = usarIdioma()
  let cargando = $state(true)
  let datos = $state<MisCompras | null>(null)
  let error = $state('')
  let aviso = $state('')
  let exito = $state('')
  let correo = $state('')
  let idBoleto = $state('')
  let conId = $state(true)
  let enviando = $state(false)
  let enviado = $state(false)
  let bajando = $state<number | null>(null)

  const fechaHora = (iso: string) => `${fechaCorta(iso, lengua.region)}, ${hora(iso, lengua.region)}`
  const grupos = $derived(
    (
      [
        { clave: 'pendientes', titulo: lengua.t('misCompras.pendientes'), icono: 'pausa', viajes: datos?.pendientes ?? [] },
        { clave: 'futuros', titulo: lengua.t('misCompras.futuros'), icono: 'calendario', viajes: datos?.futuros ?? [] },
        { clave: 'pasados', titulo: lengua.t('misCompras.pasados'), icono: 'reloj', viajes: datos?.pasados ?? [] },
      ] as Array<{ clave: string; titulo: string; icono: NombreIcono; viajes: ViajeComprado[] }>
    ).filter((g) => g.viajes.length),
  )
  const textoPolitica = $derived.by(() => {
    const p = datos?.politica
    if (!p) return ''
    const posponer = lengua.t('misCompras.politicaPosponer', { minutos: p.posponerMinutos })
    if (p.modificacionesPorAsiento === 0) return `${lengua.t('misCompras.politicaCerrada')} ${posponer}`
    const base = `${lengua.t('misCompras.politica', { minutos: p.minutosAntes, veces: p.modificacionesPorAsiento })} ${posponer}`
    if (!p.penalizacion || p.penalizacion.centavos === 0) return base
    return `${base} ${lengua.t(p.penalizacionPorAsiento ? 'misCompras.penalizacionPorAsiento' : 'misCompras.penalizacion', { monto: p.penalizacion.texto })}`
  })

  onMount(async () => {
    const deEnlace = new URLSearchParams(location.search).get('llave')
    if (deEnlace) {
      guardarLlave(deEnlace)
      replaceState(location.pathname, {})
    }
    await cargar(deEnlace ?? leerLlave())
  })

  async function cargar(llave: string | null) {
    cargando = true
    error = ''
    try {
      if (!llave) return
      const r = await api.misCompras(llave)
      guardarLlave(r.llave)
      datos = r
    } catch (e) {
      // Llave vencida: se quita. Un fallo de red o del servidor la conserva.
      if (e instanceof api.ErrorPublico && e.estado === 401) guardarLlave(null)
      aviso = lengua.error(e).titulo
    } finally {
      cargando = false
    }
  }

  async function entrarConId(e: SubmitEvent) {
    e.preventDefault()
    enviando = true
    error = ''
    try {
      const r = await api.accesoConBoleto(correo.trim(), idBoleto.replace(/\D/g, ''))
      guardarLlave(r.llave)
      aviso = ''
      await cargar(r.llave)
    } catch (e) {
      error = lengua.error(e).titulo
    } finally {
      enviando = false
    }
  }

  async function pedirEnlace(e: SubmitEvent) {
    e.preventDefault()
    enviando = true
    error = ''
    try {
      await api.pedirAcceso(correo.trim(), lengua.idioma)
      enviado = true
    } catch (e) {
      error = lengua.error(e).titulo
    } finally {
      enviando = false
    }
  }

  function salir() {
    guardarLlave(null)
    datos = null
    aviso = ''
    exito = ''
  }

  /** PDF del viaje (boletos con los datos de la factura electrónica). */
  async function descargar(v: ViajeComprado) {
    const llave = leerLlave()
    if (!llave) return
    bajando = v.id
    error = ''
    try {
      const url = URL.createObjectURL(await api.pdfViaje(llave, v.id))
      const a = document.createElement('a')
      a.href = url
      a.download = `boleto_${v.codigoBarras}.pdf`
      document.body.append(a)
      a.click()
      a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 60_000)
    } catch (e) {
      error = lengua.error(e).titulo
    } finally {
      bajando = null
    }
  }

  // Posponer: con un solo asiento posponible va marcado; con varios, el cliente marca al menos uno.
  let aPosponer = $state<ViajeComprado | null>(null)
  let marcados = $state<number[]>([])
  let posponiendo = $state(false)
  let errorPosponer = $state('')
  const posponibles = $derived(aPosponer?.boletos.filter((b) => b.posponible) ?? [])
  function abrirPosponer(v: ViajeComprado) {
    aPosponer = v
    const lista = v.boletos.filter((b) => b.posponible)
    marcados = lista.length === 1 ? [lista[0]!.id] : []
    errorPosponer = ''
  }
  async function confirmarPosponer() {
    const llave = leerLlave()
    const v = aPosponer
    if (!llave || !v) return
    if (!marcados.length) {
      errorPosponer = lengua.t('misCompras.posponerNinguno')
      return
    }
    posponiendo = true
    errorPosponer = ''
    try {
      await api.posponer(llave, v.id, marcados)
      aPosponer = null
      await cargar(llave)
      exito = lengua.t('misCompras.pospuesto')
    } catch (e) {
      errorPosponer = lengua.error(e).titulo
    } finally {
      posponiendo = false
    }
  }
</script>

<Cabeza pagina="misCompras" />

<div class="contenedor flex max-w-3xl flex-col gap-6 py-8 md:py-12">
  <h1 class="text-3xl font-bold tracking-tight text-flota md:text-4xl">{lengua.t('misCompras.titulo')}</h1>

  {#if cargando}
    <div class="h-72 animate-pulse rounded-2xl bg-cielo" aria-busy="true"></div>
  {:else if !datos}
    <section class="boleto flex flex-col gap-5 p-6 md:p-8">
      {#if aviso}<p class="aviso aviso-atencion">{aviso}</p>{/if}
      {#if enviado}
        <div class="flex items-start gap-4" role="status">
          <span class="grid size-12 shrink-0 place-items-center rounded-full bg-peten-suave text-peten"><Icono nombre="correo" tam={26} /></span>
          <div>
            <p class="font-semibold">{lengua.t('misCompras.enlaceEnviado')}</p>
            <p class="mt-1 text-sm text-grava">{lengua.t('misCompras.enlaceEnviadoTexto', { correo })}</p>
          </div>
        </div>
      {:else if conId}
        <p>{lengua.t('misCompras.accesoId')}</p>
        <form class="flex flex-col gap-5" onsubmit={entrarConId}>
          <div class="grid gap-5 sm:grid-cols-2">
            <div class="campo">
              <label class="etiqueta" for="mc-correo">{lengua.t('misCompras.correo')}</label>
              <input id="mc-correo" class="caja" type="email" required autocomplete="email" inputmode="email" bind:value={correo} />
            </div>
            <div class="campo">
              <label class="etiqueta" for="mc-id">{lengua.t('misCompras.idBoleto')}</label>
              <input id="mc-id" class="caja cifras" required inputmode="numeric" pattern={'\\s*(ID)?\\s*\\d{1,10}\\s*'} placeholder="00012345" aria-describedby="mc-id-a" bind:value={idBoleto} />
              <p id="mc-id-a" class="ayuda">{lengua.t('misCompras.idAyuda')}</p>
            </div>
          </div>
          {#if error}<p class="aviso aviso-error" role="alert">{error}</p>{/if}
          <div class="flex flex-wrap items-center gap-x-6 gap-y-3">
            <button type="submit" class="btn btn-flota" disabled={enviando}>{enviando ? lengua.t('comun.cargando') : lengua.t('misCompras.entrar')}</button>
            <button type="button" class="btn-texto text-sm" onclick={() => ((conId = false), (error = ''))}>{lengua.t('misCompras.sinId')}</button>
          </div>
        </form>
      {:else}
        <p>{lengua.t('misCompras.accesoTexto')}</p>
        <form class="flex flex-col gap-3 sm:flex-row sm:items-end" onsubmit={pedirEnlace}>
          <div class="campo flex-1">
            <label class="etiqueta" for="mc-correo2">{lengua.t('misCompras.correo')}</label>
            <input id="mc-correo2" class="caja" type="email" required autocomplete="email" inputmode="email" bind:value={correo} />
          </div>
          <button type="submit" class="btn btn-flota" disabled={enviando}>{lengua.t('misCompras.pedirEnlace')}</button>
        </form>
        {#if error}<p class="aviso aviso-error" role="alert">{error}</p>{/if}
        <p class="text-sm text-grava">{lengua.t('misCompras.accesoAyuda')}</p>
        <button type="button" class="btn-texto self-start text-sm" onclick={() => ((conId = true), (error = ''))}>{lengua.t('misCompras.conId')}</button>
      {/if}
    </section>
  {:else}
    <p class="-mt-3 flex flex-wrap items-center gap-x-3 text-sm text-grava">
      <span>{lengua.t('misCompras.de', { correo: datos.correo })}</span>
      <button type="button" class="btn-texto p-0 text-sm" onclick={salir}>{lengua.t('misCompras.salir')}</button>
    </p>
    {#if error}<p class="aviso aviso-error" role="alert">{error}</p>{/if}
    {#if exito}<p class="aviso aviso-bien" role="status">{exito}</p>{/if}

    {#if !grupos.length}
      <section class="boleto flex flex-col items-center gap-4 p-8 text-center">
        <p>{lengua.t('misCompras.vacio')}</p>
        <a href={lengua.ruta()} class="btn btn-flota">{lengua.t('nav.comprar')}</a>
      </section>
    {/if}

    {#each grupos as g (g.clave)}
      <section class="flex flex-col gap-4">
        <h2 class="flex items-center gap-2 text-xl font-bold text-flota">
          <Icono nombre={g.icono} tam={22} />{g.titulo}<span class="text-base font-normal text-grava">{g.viajes.length}</span>
        </h2>
        {#if g.clave === 'futuros' && textoPolitica}<p class="-mt-2 text-sm text-grava">{textoPolitica}</p>{/if}
        {#if g.clave === 'pendientes'}<p class="-mt-2 text-sm text-grava">{lengua.t('misCompras.pendientesTexto')}</p>{/if}

        {#each g.viajes as v (`${g.clave}-${v.id}`)}
          <article class="boleto flex flex-col gap-4 p-5 md:p-6" class:opacity-75={!v.futuro && !v.pendiente} class:pendiente={v.pendiente}>
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div class="min-w-0">
                {#if v.sentido}<p class="text-sm font-semibold {v.sentido === 'ida' ? 'text-flota' : 'text-naranja-2'}">{lengua.t(v.sentido === 'ida' ? 'salidas.ida' : 'salidas.regreso')}</p>{/if}
                <p class="flex flex-wrap items-center gap-x-2 text-lg font-bold text-flota">
                  <span>{v.origen}</span><Icono nombre="flecha-der" tam={18} class="text-grava" /><span>{v.destino}</span>
                </p>
                {#if v.pendiente}
                  <p class="text-sm text-grava line-through">{lengua.t('misCompras.original', { fecha: fechaHora(v.fecha) })}</p>
                {:else if v.boletos[0]}
                  <p class="text-sm"><HoraSubida s={v.boletos[0].salida} /></p>
                {/if}
              </div>
              {#if v.pendiente}<span class="etiqueta-estado bg-aviso-suave text-aviso">{lengua.t('misCompras.pendiente')}</span>
              {:else if v.anulado}<span class="etiqueta-estado bg-alerta-suave text-alerta">{lengua.t('misCompras.anulado')}</span>
              {:else if v.futuro}<span class="etiqueta-estado bg-peten-suave text-peten">{lengua.t('misCompras.proximo')}</span>{/if}
            </div>

            <dl class="grid grid-cols-2 gap-x-6 gap-y-3 border-t border-dashed border-linea-2 pt-4 text-sm sm:grid-cols-4">
              <div><dt class="text-grava">{lengua.t('compra.asientos')}</dt><dd class="cifras font-semibold">{v.boletos.map((b) => `${b.asiento}${b.clase === 'B' ? ' B' : ''}`).join(', ')}</dd></div>
              <div><dt class="text-grava">{lengua.t('compra.total')}</dt><dd class="cifras font-semibold">{v.total.texto}</dd></div>
              <div><dt class="text-grava">ID</dt><dd class="cifras font-semibold">{v.codigoBarras}</dd></div>
              <div>
                <dt class="text-grava">{lengua.t('compra.factura')}</dt>
                <dd class="font-medium">{v.factura && !v.factura.anulada ? lengua.t('compra.facturaDte', { numero: v.factura.numero ?? '', serie: v.factura.serie ?? '' }) : lengua.t('misCompras.facturaEnProceso')}</dd>
              </div>
            </dl>

            <div class="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              {#if v.pendiente}
                {#if v.agendable}
                  <a href={lengua.ruta(`mis-compras/${v.id}/agendar`)} class="btn btn-flota"><Icono nombre="calendario" tam={18} />{lengua.t('misCompras.agendar')}</a>
                {:else if v.motivo}<span class="text-xs text-grava">{v.motivo}</span>{/if}
              {:else if v.futuro}
                {#if v.editable}<a href={lengua.ruta(`mis-compras/${v.id}/modificar`)} class="btn btn-flota"><Icono nombre="editar" tam={18} />{lengua.t('misCompras.modificar')}</a>{/if}
                {#if v.posponible}<button type="button" class="btn btn-linea" onclick={() => abrirPosponer(v)}><Icono nombre="pausa" tam={18} />{lengua.t('misCompras.posponer')}</button>{/if}
                <button type="button" class="btn btn-linea" disabled={bajando === v.id} onclick={() => descargar(v)}><Icono nombre="descargar" tam={18} />{lengua.t('misCompras.boleto')}</button>
              {:else if v.descargarFactura}
                {#if v.factura?.urlPdf}<a href={v.factura.urlPdf} target="_blank" rel="noopener" class="btn btn-flota"><Icono nombre="recibo" tam={18} />{lengua.t('misCompras.factura')}</a>{/if}
                <button type="button" class="btn {v.factura?.urlPdf ? 'btn-linea' : 'btn-flota'}" disabled={bajando === v.id} onclick={() => descargar(v)}>
                  <Icono nombre="descargar" tam={18} />{lengua.t(v.factura?.urlPdf ? 'misCompras.boletoFactura' : 'misCompras.factura')}
                </button>
              {:else if !v.anulado}<span class="text-xs text-grava">{lengua.t('misCompras.sinFactura')}</span>{/if}
            </div>
            {#if v.futuro && !v.pendiente}
              <div class="flex flex-col gap-0.5 text-xs text-grava">
                {#if v.editable && v.limiteModificacion}<span>{lengua.t('misCompras.hasta', { fecha: fechaHora(v.limiteModificacion) })}</span>
                {:else if !v.editable && v.motivo}<span>{v.motivo}</span>{/if}
                {#if v.posponible && v.limitePosponer}<span>{lengua.t('misCompras.posponerHasta', { fecha: fechaHora(v.limitePosponer) })}</span>{/if}
              </div>
            {/if}
          </article>
        {/each}
      </section>
    {/each}
    <p class="text-xs text-grava">{lengua.t('misCompras.sinCancelar')}</p>
  {/if}
</div>

<Dialog.Root open={!!aPosponer} onOpenChange={(abierto) => !abierto && !posponiendo && (aPosponer = null)}>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-50 bg-flota/40 backdrop-blur-sm" />
    <Dialog.Content class="fixed left-1/2 top-1/2 z-50 flex w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-2xl bg-papel p-6 shadow-2xl">
      {#if aPosponer}
        <Dialog.Title class="text-xl font-bold text-flota">{lengua.t('misCompras.posponerTitulo')}</Dialog.Title>
        <Dialog.Description class="aviso aviso-atencion">{lengua.t('misCompras.posponerAviso')}</Dialog.Description>
        <p class="font-medium">{aPosponer.origen} – {aPosponer.destino}{#if aPosponer.boletos[0]}, <HoraSubida s={aPosponer.boletos[0].salida} />{/if}</p>
        {#if posponibles.length > 1}
          <fieldset class="flex flex-col gap-2">
            <legend class="mb-2 text-sm">{lengua.t('misCompras.posponerElija')}</legend>
            {#each posponibles as b (b.id)}
              <label class="marca-asiento">
                <input type="checkbox" value={b.id} bind:group={marcados} class="size-4 accent-[var(--color-flota)]" />
                <span class="font-medium">{lengua.t('pago.asiento', { numero: b.asiento })}, {lengua.t('modificar.clase', { clase: b.clase })}</span>
                <span class="ml-auto text-sm text-grava">{b.trayecto.origen.nombre} – {b.trayecto.destino.nombre}</span>
              </label>
            {/each}
          </fieldset>
        {:else if posponibles[0]}
          <p class="text-sm">{lengua.t('pago.asiento', { numero: posponibles[0].asiento })}, {lengua.t('modificar.clase', { clase: posponibles[0].clase })}</p>
        {/if}
        {#if errorPosponer}<p class="aviso aviso-error" role="alert">{errorPosponer}</p>{/if}
        <div class="mt-2 flex justify-end gap-3">
          <button type="button" class="btn btn-texto" disabled={posponiendo} onclick={() => (aPosponer = null)}>{lengua.t('misCompras.cancelar')}</button>
          <button type="button" class="btn btn-flota" disabled={posponiendo || !marcados.length} onclick={confirmarPosponer}>{lengua.t('misCompras.confirmar')}</button>
        </div>
      {/if}
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>
  .pendiente {
    box-shadow:
      0 0 0 2px var(--color-aviso),
      0 1px 2px oklch(0.3 0.085 258 / 0.08);
  }
  .etiqueta-estado {
    border-radius: 999px;
    padding: 0.25rem 0.625rem;
    font-size: 0.75rem;
    font-weight: 650;
  }
  .marca-asiento {
    display: flex;
    align-items: center;
    gap: 0.75rem;
    padding: 0.625rem 0.875rem;
    border-radius: 0.75rem;
    border: 1px solid var(--color-linea);
    cursor: pointer;
  }
  .marca-asiento:has(:checked) {
    border-color: var(--color-flota);
    background: var(--color-flota-suave);
  }
</style>
