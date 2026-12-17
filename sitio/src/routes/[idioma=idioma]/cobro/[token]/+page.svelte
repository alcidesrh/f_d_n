<script lang="ts">
  /**
   * Pago de un enlace de cobro: quien lo recibió paga con tarjeta a la
   * empresa del enlace lo que escriba, sin boletos. Dice hasta cuándo vale y
   * a nombre de quién sale la factura. Se paga una sola vez: pagado, muestra
   * el comprobante. Puede pasar por los pasos de 3-D Secure, como la compra.
   */
  import { onMount } from 'svelte'
  import { beforeNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import * as api from '#lib/dominio/api.ts'
  import { centavosDeMonto, fechaLarga, hora, montoParaApi, quetzales } from '#lib/dominio/modelo.ts'
  import { cargarHuella, datosNavegador, recolectarDispositivo } from '#lib/dominio/tresDs.ts'
  import type { EnlaceCobro, ResultadoCobroEnlace, SolicitudCobroEnlace } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import CamposTarjeta from '#lib/pago/CamposTarjeta.svelte'
  import DesafioBanco from '#lib/pago/DesafioBanco.svelte'
  import Procesando from '#lib/pago/Procesando.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import type { NombreIcono } from '#lib/ui/iconos.ts'

  const lengua = usarIdioma()
  const token = $derived(page.params.token ?? '')
  const fechaYHora = (iso: string) => `${fechaLarga(iso, lengua.region)}, ${hora(iso, lengua.region)}`

  let enlace = $state<EnlaceCobro | null>(null)
  let cargando = $state(true)
  let errorCarga = $state<'no_existe' | 'red' | null>(null)
  let f = $state({ monto: '', concepto: '', nombre: '', apellido: '', correo: '', telefono: '' })
  let pagando = $state(false)
  let intentado = $state(false)
  let error = $state<{ titulo: string; detalle?: string | null } | null>(null)
  let campos = $state<CamposTarjeta | null>(null)
  let desafio = $state<{ url: string; campos: Record<string, string>; ancho: string; alto: string; fin: (d: Record<string, string> | null) => void } | null>(null)

  /** Lo que se muestra en vez del formulario: no existe, no cargó, venció o se anuló. */
  const aviso = $derived.by<{ icono: NombreIcono; texto: string; reintentar?: boolean } | null>(() => {
    if (errorCarga === 'no_existe') return { icono: 'alerta', texto: lengua.t('cobro.noExiste') }
    if (errorCarga === 'red') return { icono: 'alerta', texto: lengua.t('errores.red'), reintentar: true }
    if (enlace?.estado === 'vencido') return { icono: 'reloj', texto: lengua.t('cobro.vencido') }
    if (enlace?.estado === 'anulado') return { icono: 'alerta', texto: lengua.t('cobro.anulado') }
    return null
  })

  // El botón muestra el monto ya leído: quien paga ve cuánto se cobrará.
  const centavos = $derived(centavosDeMonto(f.monto))
  const maximo = $derived(enlace ? quetzales(enlace.maximo.centavos, lengua.region) : '')
  const fallas = $derived.by(() => {
    const r: Partial<Record<keyof typeof f, string>> = {}
    const req = lengua.t('pago.requerido')
    if (!f.monto.trim()) r.monto = req
    else if ((centavos ?? 0) < 100) r.monto = lengua.t('cobro.montoInvalido')
    else if ((centavos ?? 0) > (enlace?.maximo.centavos ?? 0)) r.monto = lengua.t('cobro.montoMaximo', { maximo })
    if (!f.concepto.trim()) r.concepto = req
    if (!f.nombre.trim()) r.nombre = req
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.correo.trim())) r.correo = lengua.t('pago.emailInvalido')
    return r
  })
  const falla = (campo: keyof typeof f) => (intentado ? fallas[campo] : undefined)

  function avisarSalida(e: BeforeUnloadEvent) {
    if (pagando) e.preventDefault()
  }
  beforeNavigate(({ cancel }) => {
    if (pagando) cancel()
  })

  async function cargar() {
    cargando = true
    errorCarga = null
    try {
      enlace = await api.enlaceCobro(token)
    } catch (e) {
      errorCarga = e instanceof api.ErrorPublico && e.estado === 404 ? 'no_existe' : 'red'
    } finally {
      cargando = false
    }
    if (enlace?.estado === 'vigente') {
      const h = await api.huellaEnlace(token).catch(() => null)
      if (h?.script) cargarHuella(h.script)
    }
  }

  onMount(() => {
    window.addEventListener('beforeunload', avisarSalida)
    void cargar()
    return () => window.removeEventListener('beforeunload', avisarSalida)
  })

  function desafiar(url: string, c: Record<string, string>, ancho: string, alto: string) {
    return new Promise<Record<string, string> | null>((resolve) => {
      desafio = { url, campos: c, ancho, alto, fin: (d) => ((desafio = null), resolve(d)) }
    })
  }

  async function pagar(e: SubmitEvent) {
    e.preventDefault()
    intentado = true
    const tarjetaLista = campos?.validar() ?? false
    if (Object.keys(fallas).length || !tarjetaLista || centavos === null || !campos) {
      error = { titulo: lengua.t('pago.revise') }
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    pagando = true
    error = null
    const solicitud: SolicitudCobroEnlace = {
      cobro: {
        monto: montoParaApi(centavos),
        concepto: f.concepto.trim(),
        nombre: f.nombre.trim(),
        apellido: f.apellido.trim() || undefined,
        correo: f.correo.trim(),
        telefono: f.telefono.trim() || undefined,
      },
      ...campos.datos(),
      navegador: datosNavegador(),
    }
    try {
      let r: ResultadoCobroEnlace = await api.pagarEnlace(token, solicitud)
      // Pasos de 3-D Secure hasta que el banco apruebe (los rechazos llegan como error).
      for (let paso = 0; r.estado !== 'completado'; paso++) {
        if (paso > 4) throw new Error(lengua.t('pago.sinFin'))
        let continuar: Record<string, string> = {}
        if (r.estado === 'dispositivo') await recolectarDispositivo(r.url, r.campos, r.origenes)
        else {
          const respuesta = await desafiar(r.url, r.campos, r.ancho, r.alto)
          if (respuesta === null) throw new Error(lengua.t('pago.cancelado'))
          continuar = respuesta
        }
        r = await api.pagarEnlace(token, { ...solicitud, continuar })
      }
      if (enlace) enlace = { ...enlace, estado: 'pagado', pago: r.pago }
      campos.limpiar()
      scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      error = e instanceof api.ErrorPublico ? lengua.error(e) : { titulo: e instanceof Error ? e.message : String(e) }
      // Si el enlace cambió mientras tanto (ya pagado, vencido, anulado), se muestra cómo quedó.
      if (e instanceof api.ErrorPublico && ['enlace_pagado', 'cobro_duplicado', 'enlace_vencido', 'enlace_anulado'].includes(e.codigo))
        enlace = await api.enlaceCobro(token).catch(() => enlace)
    } finally {
      desafio = null
      pagando = false
    }
  }

  const [antesTerminos, despuesTerminos] = $derived(lengua.t('pago.aceptaTerminos').split('{terminos}'))
</script>

<Cabeza pagina="cobro" />

<div class="contenedor flex max-w-3xl flex-col gap-8 py-8 md:py-12">
  {#if cargando}
    <div class="h-96 animate-pulse rounded-2xl bg-cielo" role="status" aria-label={lengua.t('comun.cargando')}></div>
  {:else if aviso}
    <section class="flex flex-col items-center gap-4 rounded-2xl bg-cielo px-6 py-10 text-center">
      <Icono nombre={aviso.icono} tam={36} class="text-aviso" />
      <p class="font-medium">{aviso.texto}</p>
      {#if aviso.reintentar}<button type="button" class="btn btn-linea" onclick={cargar}>{lengua.t('comun.reintentar')}</button>{/if}
    </section>
  {:else if enlace?.pago}
    <!-- Pagado: el comprobante. -->
    <section class="boleto flex flex-col gap-5 p-6">
      <div class="flex items-start gap-4">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-peten-suave text-peten"><Icono nombre="bien" tam={26} /></span>
        <div>
          <h1 class="text-2xl font-bold text-flota">{lengua.t('cobro.listo')}</h1>
          <p class="mt-1 text-grava">{lengua.t('cobro.listoTexto', { empresa: enlace.empresa })}</p>
        </div>
      </div>
      <div class="perforacion"></div>
      <dl class="grid gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
        <div class="sm:col-span-2">
          <dt class="text-grava">{lengua.t('cobro.monto')}</dt>
          <dd class="hora text-3xl text-flota">{quetzales(enlace.pago.monto.centavos, lengua.region)}</dd>
        </div>
        <div><dt class="text-grava">{lengua.t('cobro.concepto')}</dt><dd class="font-medium">{enlace.pago.concepto}</dd></div>
        <div><dt class="text-grava">{lengua.t('cobro.autorizacion')}</dt><dd class="cifras font-medium">{enlace.pago.autorizacion ?? '–'}</dd></div>
        <div><dt class="text-grava">{lengua.t('cobro.tarjetaUsada')}</dt><dd class="font-medium">{enlace.pago.tarjeta}</dd></div>
        <div><dt class="text-grava">{lengua.t('cobro.fecha')}</dt><dd class="font-medium first-letter:uppercase">{fechaYHora(enlace.pago.fecha)}</dd></div>
        {#if enlace.factura}
          <div class="sm:col-span-2"><dt class="text-grava">{lengua.t('pago.factura')}</dt><dd class="font-medium">{enlace.factura.nombre}, NIT {enlace.factura.nit}</dd></div>
        {/if}
      </dl>
      {#if enlace.pago.factura?.pdf}
        <a href={enlace.pago.factura.pdf} target="_blank" rel="noopener" class="btn btn-linea self-start"><Icono nombre="recibo" tam={18} />{lengua.t('cobro.verFactura')}</a>
      {:else if enlace.pago.facturaPendiente}
        <p class="text-sm text-grava">{lengua.t('cobro.facturaPendiente')}</p>
      {/if}
      <p class="aviso aviso-info flex items-center gap-2 text-sm"><Icono nombre="info" tam={18} />{lengua.t('cobro.guarde')}</p>
    </section>
  {:else if enlace}
    <header class="flex flex-col gap-2">
      <h1 class="text-3xl font-bold tracking-tight text-flota md:text-4xl">{lengua.t('cobro.titulo', { empresa: enlace.empresa })}</h1>
      <p class="text-grava">{lengua.t('cobro.intro')}</p>
      <p class="flex items-center gap-1.5 text-sm text-grava"><Icono nombre="reloj" tam={16} /><span class="first-letter:uppercase">{lengua.t('cobro.vence', { fecha: fechaYHora(enlace.expira) })}</span></p>
    </header>

    <form novalidate class="flex flex-col gap-10" onsubmit={pagar}>
      <fieldset class="min-w-0">
        <legend class="seccion-titulo"><span class="hora text-naranja">1</span>{lengua.t('cobro.pago')}</legend>
        <p class="mb-5 text-sm text-grava">
          {enlace.factura ? lengua.t('cobro.conFactura', { nombre: enlace.factura.nombre, nit: enlace.factura.nit }) : lengua.t('cobro.sinFactura')}
        </p>
        <div class="grid gap-x-5 gap-y-5 md:grid-cols-[12rem_minmax(0,1fr)]">
          <div class="campo">
            <label class="etiqueta" for="c-monto">{lengua.t('cobro.monto')}</label>
            <div class="relative">
              <span class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-semibold text-grava">Q</span>
              <input id="c-monto" class="caja cifras pl-8 text-lg font-semibold" inputmode="decimal" placeholder="0.00" bind:value={f.monto} aria-invalid={!!falla('monto')} aria-describedby="c-monto-n" />
            </div>
            {#if falla('monto')}<p id="c-monto-n" class="falla">{falla('monto')}</p>{:else}<p id="c-monto-n" class="ayuda">{lengua.t('cobro.montoAyuda', { maximo })}</p>{/if}
          </div>
          <div class="campo">
            <label class="etiqueta" for="c-concepto">{lengua.t('cobro.concepto')}</label>
            <input id="c-concepto" class="caja" maxlength="120" bind:value={f.concepto} aria-invalid={!!falla('concepto')} aria-describedby="c-concepto-n" />
            {#if falla('concepto')}<p id="c-concepto-n" class="falla">{falla('concepto')}</p>{:else}<p id="c-concepto-n" class="ayuda">{lengua.t('cobro.conceptoAyuda')}</p>{/if}
          </div>
        </div>
      </fieldset>

      <fieldset class="min-w-0">
        <legend class="seccion-titulo"><span class="hora text-naranja">2</span>{lengua.t('pago.datos')}</legend>
        <div class="grid gap-x-5 gap-y-5 md:grid-cols-2">
          {@render texto('nombre', lengua.t('pago.nombre'), { autocomplete: 'given-name', maxlength: 100 })}
          {@render texto('apellido', lengua.t('pago.apellido'), { autocomplete: 'family-name', maxlength: 100 })}
          {@render texto('correo', lengua.t('pago.email'), { autocomplete: 'email', type: 'email', inputmode: 'email', ayuda: lengua.t('cobro.emailAyuda') })}
          {@render texto('telefono', lengua.t('pago.telefono'), { autocomplete: 'tel', type: 'tel', inputmode: 'tel', maxlength: 30 })}
        </div>
      </fieldset>

      <fieldset class="min-w-0">
        <legend class="seccion-titulo"><span class="hora text-naranja">3</span>{lengua.t('pago.tarjeta')}</legend>
        <CamposTarjeta bind:this={campos} {intentado} prefijo="c" />
      </fieldset>

      {#if error}
        <div class="aviso aviso-error" role="alert">
          <p class="font-semibold">{lengua.t('cobro.errorTitulo')}</p>
          <p class="mt-1">{error.titulo}</p>
          {#if error.detalle}<p class="mt-1 text-sm">{error.detalle}</p>{/if}
        </div>
      {/if}

      <div class="flex flex-col gap-4">
        <p class="text-sm text-grava">
          {antesTerminos}<a href={lengua.ruta('politicas')} target="_blank" class="font-semibold text-flota underline underline-offset-2">{lengua.t('pago.terminos')}</a>{despuesTerminos}
        </p>
        <button type="submit" class="btn btn-compra w-full py-3.5 text-base sm:w-auto sm:self-start sm:px-10" disabled={pagando}>
          <Icono nombre="candado" tam={20} />{pagando
            ? lengua.t('pago.pagando')
            : centavos !== null && centavos >= 100
              ? lengua.t('cobro.pagar', { monto: quetzales(centavos, lengua.region) })
              : lengua.t('cobro.pagarSinMonto')}
        </button>
        <p class="flex items-center gap-1.5 text-xs text-grava"><Icono nombre="escudo" tam={16} />{lengua.t('pago.seguro')}</p>
      </div>
    </form>
  {/if}
</div>

{#if pagando && !desafio}<Procesando texto={lengua.t('pago.pagando')} />{/if}
{#if desafio}
  <DesafioBanco url={desafio.url} campos={desafio.campos} ancho={desafio.ancho} alto={desafio.alto} alTerminar={desafio.fin} />
{/if}

{#snippet texto(
  campo: 'nombre' | 'apellido' | 'correo' | 'telefono',
  etiqueta: string,
  o: { autocomplete?: AutoFill; type?: string; inputmode?: 'email' | 'tel'; ayuda?: string; maxlength?: number },
)}
  <div class="campo">
    <label class="etiqueta" for="c-{campo}">{etiqueta}</label>
    <input
      id="c-{campo}"
      class="caja"
      type={o.type ?? 'text'}
      inputmode={o.inputmode}
      autocomplete={o.autocomplete}
      maxlength={o.maxlength}
      bind:value={f[campo]}
      aria-invalid={!!falla(campo)}
      aria-describedby="c-{campo}-n"
    />
    {#if falla(campo)}<p id="c-{campo}-n" class="falla">{falla(campo)}</p>{:else if o.ayuda}<p id="c-{campo}-n" class="ayuda">{o.ayuda}</p>{/if}
  </div>
{/snippet}

<style>
  .seccion-titulo {
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    margin-bottom: 1.25rem;
    font-size: 1.25rem;
    font-weight: 700;
    color: var(--color-flota);
  }
  .seccion-titulo .hora {
    font-size: 1.5rem;
  }
</style>
