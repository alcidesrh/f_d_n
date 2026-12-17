<script lang="ts">
  /**
   * Pago: sus datos y la dirección de la tarjeta (el banco la pide para 3-D
   * Secure), la tarjeta y, si quiere, la factura con NIT (la razón social se
   * busca sola en la SAT). Al lado, el boleto de lo apartado con el tiempo que
   * queda. Pagar puede pasar por la huella del dispositivo y el desafío del
   * banco antes de aprobarse. Salir sin pagar suelta los asientos.
   */
  import { onMount } from 'svelte'
  import { beforeNavigate, goto } from '$app/navigation'
  import { carrito } from '#lib/compra/carrito.svelte.ts'
  import { configuracion } from '#lib/compra/catalogos.svelte.ts'
  import { viaje } from '#lib/compra/viaje.svelte.ts'
  import * as api from '#lib/dominio/api.ts'
  import { exigeCodigoPostal, expiraValida, luhn, marca, nitValido, normalizarNit, paises, regionParaBanco } from '#lib/dominio/modelo.ts'
  import { cargarHuella, datosNavegador, recolectarDispositivo } from '#lib/dominio/tresDs.ts'
  import type { MonedaPago, Region, ResultadoPago, SolicitudPago } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import DesafioBanco from '#lib/pago/DesafioBanco.svelte'
  import ResumenCompra from '#lib/pago/ResumenCompra.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const lengua = usarIdioma()

  let f = $state({
    nombre: '',
    apellido: '',
    email: '',
    telefono: '',
    pais: 'GT',
    regionId: '' as number | '',
    region: '',
    ciudad: '',
    direccion: '',
    codigoPostal: '',
    titular: '',
    numero: '',
    expira: '',
    cvv: '',
    nit: 'CF',
    nombreFactura: '',
  })
  let moneda = $state<MonedaPago>('GTQ')
  let cargando = $state(true)
  let vencido = $state(false)
  let pagando = $state(false)
  let intentado = $state(false)
  let error = $state<{ titulo: string; detalle?: string | null } | null>(null)
  let desafio = $state<{ url: string; campos: Record<string, string>; ancho: string; alto: string; fin: (d: Record<string, string> | null) => void } | null>(null)
  let completado = false

  const listaPaises = $derived(paises(lengua.idioma))
  const usaCodigoPostal = $derived(exigeCodigoPostal(f.pais))
  const totalCobro = $derived((moneda === 'USD' ? carrito.datos?.totalDolares?.texto : null) ?? carrito.datos?.total?.texto ?? '')
  const nombreComprador = $derived([f.nombre, f.apellido].map((p) => p.trim()).filter(Boolean).join(' '))
  const tipoTarjeta = $derived(marca(f.numero.replace(/\D/g, '')))

  // País → departamento → ciudad: de una lista donde hay datos; a mano donde no.
  let regiones = $state<Region[]>([])
  let ciudades = $state<string[]>([])
  let pedidoRegiones = 0
  let pedidoCiudades = 0
  $effect(() => {
    const pais = f.pais
    const pedido = ++pedidoRegiones
    regiones = []
    ciudades = []
    f.regionId = ''
    f.region = ''
    f.ciudad = ''
    if (pais) void api.regiones(pais).catch(() => []).then((l) => pedido === pedidoRegiones && (regiones = l))
  })
  $effect(() => {
    const id = f.regionId
    const pedido = ++pedidoCiudades
    ciudades = []
    f.ciudad = ''
    if (typeof id === 'number') void api.ciudades(id).catch(() => []).then((l) => pedido === pedidoCiudades && (ciudades = l))
  })

  // Con NIT, la factura sale a nombre de la razón social de la SAT (se busca sola al escribirlo).
  let consultaNit = $state<{ nit: string; estado: 'cf' | 'buscando' | 'encontrado' | 'inexistente' | 'sin_respuesta' }>({ nit: 'CF', estado: 'cf' })
  let esperaNit: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    const nit = normalizarNit(f.nit)
    if (nit === consultaNit.nit) return
    clearTimeout(esperaNit)
    if (consultaNit.estado === 'encontrado') f.nombreFactura = ''
    consultaNit = { nit, estado: 'cf' }
    if (nit !== 'CF' && nitValido(nit)) esperaNit = setTimeout(() => void buscarNit(nit), 400)
  })
  async function buscarNit(nit: string) {
    consultaNit.estado = 'buscando'
    try {
      const r = await api.nit(nit)
      if (consultaNit.nit !== nit) return
      consultaNit.estado = 'encontrado'
      f.nombreFactura = r.nombre
    } catch (e) {
      if (consultaNit.nit !== nit) return
      consultaNit.estado = e instanceof api.ErrorPublico && e.estado === 404 ? 'inexistente' : 'sin_respuesta'
    }
  }

  /** Número con espacios cada cuatro; vence como MM/AA. */
  function formatearNumero(e: Event & { currentTarget: HTMLInputElement }) {
    f.numero = e.currentTarget.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
  }
  function formatearVence(e: Event & { currentTarget: HTMLInputElement }) {
    const d = e.currentTarget.value.replace(/\D/g, '').slice(0, 4)
    f.expira = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
  }

  const fallas = $derived.by(() => {
    const r: Partial<Record<keyof typeof f, string>> = {}
    const req = lengua.t('pago.requerido')
    if (!f.nombre.trim()) r.nombre = req
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email.trim())) r.email = lengua.t('pago.emailInvalido')
    if (!f.pais) r.pais = req
    if (regiones.length) {
      if (f.regionId === '') r.regionId = req
    } else if (usaCodigoPostal && !/^[A-Za-z]{2}$/.test(f.region.trim())) r.region = lengua.t('pago.regionInvalida')
    if (!f.ciudad.trim()) r.ciudad = req
    if (!f.direccion.trim()) r.direccion = req
    if (usaCodigoPostal && !f.codigoPostal.trim()) r.codigoPostal = req
    if (!f.titular.trim()) r.titular = req
    const numero = f.numero.replace(/\D/g, '')
    if (!luhn(numero) || !marca(numero)) r.numero = lengua.t('pago.tarjetaInvalida')
    if (!expiraValida(f.expira)) r.expira = lengua.t('pago.venceInvalida')
    if (!/^\d{3,4}$/.test(f.cvv.trim())) r.cvv = lengua.t('pago.cvvInvalido')
    if (normalizarNit(f.nit) !== 'CF' && !nitValido(f.nit)) r.nit = lengua.t('pago.nitInvalido')
    return r
  })
  const falla = (campo: keyof typeof f) => (intentado ? fallas[campo] : undefined)

  function avisarSalida(e: BeforeUnloadEvent) {
    if (pagando) e.preventDefault()
  }

  onMount(() => {
    window.addEventListener('beforeunload', avisarSalida)
    void (async () => {
      await Promise.all([carrito.refrescar(), configuracion.cargar()])
      cargando = false
      if (carrito.token && !carrito.vacio) {
        const h = await api.huella(carrito.token).catch(() => null)
        if (h?.script) cargarHuella(h.script)
      }
    })()
    return () => window.removeEventListener('beforeunload', avisarSalida)
  })

  // Salir sin pagar suelta los asientos: otros clientes y las taquillas los ven libres de nuevo.
  beforeNavigate(({ to, cancel, type }) => {
    if (pagando) return cancel()
    if (type === 'leave' || completado) return
    if (!to?.url.pathname.includes('/compra/')) void carrito.vaciar()
  })

  function urlInicio() {
    const b = viaje.busqueda
    const q = new URLSearchParams()
    if (b.origen && b.destino) {
      q.set('o', String(b.origen))
      q.set('d', String(b.destino))
      if (b.fecha) q.set('f', b.fecha)
      if (b.idaVuelta) q.set('r', b.regreso ?? '')
    }
    return `${lengua.ruta()}${q.size ? `?${q}` : ''}`
  }
  const volver = () => goto(urlInicio())
  function cancelarCompra() {
    viaje.cancelar()
    void goto(lengua.ruta())
  }
  async function vencio() {
    await carrito.refrescar()
    if (carrito.vacio) vencido = true
  }

  function desafiar(url: string, campos: Record<string, string>, ancho: string, alto: string) {
    return new Promise<Record<string, string> | null>((resolve) => {
      desafio = { url, campos, ancho, alto, fin: (d) => ((desafio = null), resolve(d)) }
    })
  }

  async function pagar(e: SubmitEvent) {
    e.preventDefault()
    intentado = true
    if (Object.keys(fallas).length) {
      error = { titulo: lengua.t('pago.revise') }
      requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }
    const token = carrito.token
    if (!token) return
    pagando = true
    error = null
    const region = regiones.find((r) => r.id === f.regionId)
    const solicitud: SolicitudPago = {
      comprador: {
        nombre: f.nombre.trim(),
        apellido: f.apellido.trim() || undefined,
        email: f.email.trim(),
        telefono: f.telefono.trim() || undefined,
        nit: normalizarNit(f.nit),
        nombreFactura: f.nombreFactura.trim() || undefined,
      },
      tarjeta: { numero: f.numero.replace(/\D/g, ''), expira: f.expira, cvv: f.cvv.trim(), titular: f.titular.trim() },
      facturacion: {
        pais: f.pais,
        region: region ? regionParaBanco(f.pais, region) : f.region.trim() || undefined,
        ciudad: f.ciudad.trim(),
        direccion: f.direccion.trim(),
        codigoPostal: usaCodigoPostal && f.codigoPostal ? f.codigoPostal.trim() : undefined,
      },
      navegador: datosNavegador(),
      moneda: moneda === 'USD' && carrito.datos?.totalDolares ? 'USD' : 'GTQ',
    }
    try {
      let r: ResultadoPago = await api.pagar(token, solicitud)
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
        r = await api.pagar(token, { ...solicitud, continuar })
      }
      completado = true
      carrito.olvidar()
      viaje.cancelar()
      pagando = false
      await goto(lengua.ruta(`compra/${token}`))
    } catch (e) {
      error = e instanceof api.ErrorPublico ? lengua.error(e) : { titulo: e instanceof Error ? e.message : String(e) }
      if (e instanceof api.ErrorPublico && e.codigo === 'carrito_vencido') await vencio()
    } finally {
      desafio = null
      pagando = false
    }
  }

  const [antesTerminos, despuesTerminos] = $derived(lengua.t('pago.aceptaTerminos').split('{terminos}'))
</script>

<Cabeza pagina="pago" />

<div class="contenedor py-6 md:py-10" class:max-lg:pb-32={!cargando && !carrito.vacio}>
  {#if cargando}
    <div class="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]" aria-busy="true">
      <div class="h-[32rem] animate-pulse rounded-2xl bg-cielo"></div>
      <div class="h-72 animate-pulse rounded-2xl bg-cielo"></div>
    </div>
  {:else if carrito.vacio}
    <div class="boleto mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-10 text-center">
      <span class="grid size-14 place-items-center rounded-full bg-flota-suave text-flota"><Icono nombre="reloj" tam={28} /></span>
      <p class="text-lg font-medium">{vencido ? lengua.t('pago.vencido') : lengua.t('pago.sinCarrito')}</p>
      <button type="button" class="btn btn-flota" onclick={volver}>{vencido ? lengua.t('pago.elegirDeNuevo') : lengua.t('pago.buscar')}</button>
    </div>
  {:else}
    <div class="mb-6 flex items-center gap-3">
      <button type="button" class="btn-texto -ml-2 px-2 py-1" disabled={pagando} onclick={volver}><Icono nombre="flecha-izq" tam={18} />{lengua.t('pago.volver')}</button>
    </div>
    <h1 class="mb-6 text-3xl font-bold tracking-tight text-flota md:text-4xl">{lengua.t('pago.titulo')}</h1>

    <form id="pago" novalidate class="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-10" onsubmit={pagar}>
      <aside class="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1" aria-labelledby="resumen-compra">
        <ResumenCompra bind:moneda bloqueada={pagando} alVencer={vencio}>
          <div class="hidden flex-col gap-3 lg:flex">
            <button type="submit" class="btn btn-compra w-full py-3.5 text-base" disabled={pagando}>
              <Icono nombre="candado" tam={20} />{pagando ? lengua.t('pago.pagando') : lengua.t('pago.pagar', { total: totalCobro })}
            </button>
            <button type="button" class="btn-texto self-center text-sm" disabled={pagando} onclick={cancelarCompra}>{lengua.t('barra.cancelar')}</button>
          </div>
          <p class="mt-3 flex items-center justify-center gap-1.5 text-xs text-grava"><Icono nombre="escudo" tam={16} />{lengua.t('pago.seguro')}</p>
        </ResumenCompra>
      </aside>

      <div class="flex flex-col gap-10 lg:col-start-1 lg:row-start-1">
        <fieldset class="seccion">
          <legend class="seccion-titulo"><span class="hora text-naranja">1</span>{lengua.t('pago.datos')}</legend>
          <div class="grid gap-x-5 gap-y-5 md:grid-cols-2">
            {@render texto('nombre', 'pago.nombre', { autocomplete: 'given-name' })}
            {@render texto('apellido', 'pago.apellido', { autocomplete: 'family-name' })}
            {@render texto('email', 'pago.email', { autocomplete: 'email', type: 'email', inputmode: 'email', ayuda: lengua.t('pago.emailAyuda') })}
            {@render texto('telefono', 'pago.telefono', { autocomplete: 'tel', type: 'tel', inputmode: 'tel' })}
            <div class="campo">
              <label class="etiqueta" for="p-pais">{lengua.t('pago.pais')}</label>
              <select id="p-pais" class="caja" autocomplete="country" bind:value={f.pais}>
                {#each listaPaises as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
              </select>
            </div>
            {#if regiones.length}
              <div class="campo">
                <label class="etiqueta" for="p-regionId">{lengua.t('pago.region')}</label>
                <select id="p-regionId" class="caja" autocomplete="address-level1" bind:value={f.regionId} aria-invalid={!!falla('regionId')}>
                  <option value="" disabled></option>
                  {#each regiones as r (r.id)}<option value={r.id}>{r.nombre}</option>{/each}
                </select>
                {#if falla('regionId')}<p class="falla">{falla('regionId')}</p>{/if}
              </div>
            {:else}
              {@render texto('region', usaCodigoPostal ? 'pago.regionCodigo' : 'pago.region', { autocomplete: 'address-level1' })}
            {/if}
            {#if ciudades.length}
              <div class="campo">
                <label class="etiqueta" for="p-ciudad">{lengua.t('pago.ciudad')}</label>
                <select id="p-ciudad" class="caja" autocomplete="address-level2" bind:value={f.ciudad} aria-invalid={!!falla('ciudad')}>
                  <option value="" disabled></option>
                  {#each ciudades as c (c)}<option value={c}>{c}</option>{/each}
                </select>
                {#if falla('ciudad')}<p class="falla">{falla('ciudad')}</p>{/if}
              </div>
            {:else}
              {@render texto('ciudad', 'pago.ciudad', { autocomplete: 'address-level2', maxlength: 50 })}
            {/if}
            {@render texto('direccion', 'pago.calle', { autocomplete: 'address-line1', maxlength: 60, ancho: !usaCodigoPostal })}
            {#if usaCodigoPostal}{@render texto('codigoPostal', 'pago.codigoPostal', { autocomplete: 'postal-code', maxlength: 10 })}{/if}
          </div>
        </fieldset>

        <fieldset class="seccion">
          <legend class="seccion-titulo"><span class="hora text-naranja">2</span>{lengua.t('pago.tarjeta')}</legend>
          <p class="-mt-2 mb-5 text-sm text-grava">{lengua.t('pago.tarjetaAyuda')}</p>
          <div class="grid grid-cols-2 gap-x-5 gap-y-5">
            <div class="campo col-span-2">
              <label class="etiqueta" for="p-numero">{lengua.t('pago.numero')}</label>
              <div class="relative">
                <input id="p-numero" class="caja cifras pr-24" autocomplete="cc-number" inputmode="numeric" value={f.numero} oninput={formatearNumero} aria-invalid={!!falla('numero')} aria-describedby="p-numero-f" />
                {#if tipoTarjeta}<span class="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-flota">{tipoTarjeta === 'visa' ? 'VISA' : 'Mastercard'}</span>{/if}
              </div>
              {#if falla('numero')}<p id="p-numero-f" class="falla">{falla('numero')}</p>{/if}
            </div>
            <div class="campo col-span-2 md:col-span-1">
              <label class="etiqueta" for="p-titular">{lengua.t('pago.titular')}</label>
              <input id="p-titular" class="caja" autocomplete="cc-name" bind:value={f.titular} aria-invalid={!!falla('titular')} />
              {#if falla('titular')}<p class="falla">{falla('titular')}</p>{/if}
            </div>
            <div class="campo max-md:col-span-1">
              <label class="etiqueta" for="p-expira">{lengua.t('pago.vence')}</label>
              <input id="p-expira" class="caja cifras" placeholder="MM/AA" autocomplete="cc-exp" inputmode="numeric" value={f.expira} oninput={formatearVence} aria-invalid={!!falla('expira')} />
              {#if falla('expira')}<p class="falla">{falla('expira')}</p>{/if}
            </div>
            <div class="campo max-md:col-span-1 md:col-start-2">
              <label class="etiqueta" for="p-cvv">{lengua.t('pago.cvv')}</label>
              <input id="p-cvv" class="caja cifras md:max-w-40" autocomplete="cc-csc" inputmode="numeric" maxlength="4" bind:value={f.cvv} aria-invalid={!!falla('cvv')} />
              {#if falla('cvv')}<p class="falla">{falla('cvv')}</p>{/if}
            </div>
          </div>
        </fieldset>

        <fieldset class="seccion">
          <legend class="seccion-titulo"><span class="hora text-naranja">3</span>{lengua.t('pago.factura')} <span class="text-sm font-normal text-grava">{lengua.t('pago.opcional')}</span></legend>
          <p class="-mt-2 mb-5 text-sm text-grava">{lengua.t('pago.facturaAyuda')}</p>
          <div class="grid gap-x-5 gap-y-5 md:grid-cols-[12rem_minmax(0,1fr)]">
            <div class="campo">
              <label class="etiqueta" for="p-nit">{lengua.t('pago.nit')}</label>
              <input id="p-nit" class="caja cifras" bind:value={f.nit} aria-invalid={!!falla('nit')} aria-describedby="p-nit-a" />
              {#if falla('nit')}<p class="falla">{falla('nit')}</p>{:else}<p id="p-nit-a" class="ayuda">{consultaNit.estado === 'buscando' ? lengua.t('pago.nitBuscando') : lengua.t('pago.nitAyuda')}</p>{/if}
            </div>
            <div class="campo">
              <label class="etiqueta" for="p-nombreFactura">{lengua.t('pago.nombreFactura')}</label>
              <input id="p-nombreFactura" class="caja" autocomplete="organization" maxlength="255" placeholder={nombreComprador} readonly={consultaNit.estado === 'encontrado'} bind:value={f.nombreFactura} aria-describedby="p-nf-a" />
              <p id="p-nf-a" class="ayuda">
                {consultaNit.estado === 'encontrado' ? lengua.t('pago.nombreFacturaSat') : consultaNit.estado === 'sin_respuesta' ? lengua.t('pago.nombreFacturaSinSat') : lengua.t('pago.nombreFacturaAyuda')}
              </p>
            </div>
          </div>
          {#if consultaNit.estado === 'inexistente'}<p class="aviso aviso-atencion mt-4">{lengua.t('errores.comprador_nit')}</p>{/if}
        </fieldset>

        {#if error}
          <div class="aviso aviso-error" role="alert">
            <p class="font-semibold">{lengua.t('pago.errorTitulo')}</p>
            <p class="mt-1">{error.titulo}</p>
            {#if error.detalle}<p class="mt-1 text-sm">{error.detalle}</p>{/if}
          </div>
        {/if}

        <p class="text-sm text-grava">
          {antesTerminos}<a href={lengua.ruta('politicas')} target="_blank" class="font-semibold text-flota underline underline-offset-2">{lengua.t('pago.terminos')}</a>{despuesTerminos}
        </p>
      </div>

      <div class="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
        <div class="contenedor flex items-center gap-2 py-3">
          <button type="button" class="btn-texto shrink-0 px-2 text-sm" disabled={pagando} onclick={cancelarCompra}>{lengua.t('barra.cancelar')}</button>
          <button type="submit" class="btn btn-compra min-w-0 flex-1 py-3 leading-tight" disabled={pagando}>
            <Icono nombre="candado" tam={18} /><span class="truncate">{pagando ? lengua.t('pago.pagando') : lengua.t('pago.pagar', { total: totalCobro })}</span>
          </button>
        </div>
      </div>
    </form>
  {/if}
</div>

{#if pagando && !desafio}
  <div class="fixed inset-0 z-[100] grid place-items-center bg-papel/60 p-4 backdrop-blur-md" role="status" aria-label={lengua.t('pago.pagando')}>
    <div class="flex w-full max-w-sm flex-col items-center gap-4 text-center">
      <p class="font-semibold text-flota">{lengua.t('pago.pagando')}</p>
      <div class="progreso h-1 w-full overflow-hidden rounded-full bg-flota-suave"><span></span></div>
      <p class="text-sm text-tinta">{lengua.t('pago.noCierre')}</p>
    </div>
  </div>
{/if}
{#if desafio}
  <DesafioBanco url={desafio.url} campos={desafio.campos} ancho={desafio.ancho} alto={desafio.alto} alTerminar={desafio.fin} />
{/if}

{#snippet texto(
  campo: 'nombre' | 'apellido' | 'email' | 'telefono' | 'region' | 'ciudad' | 'direccion' | 'codigoPostal',
  etiqueta: Parameters<typeof lengua.t>[0],
  o: { autocomplete?: AutoFill; type?: string; inputmode?: 'email' | 'tel' | 'numeric'; ayuda?: string; maxlength?: number; ancho?: boolean },
)}
  <div class="campo" class:md:col-span-2={o.ancho}>
    <label class="etiqueta" for="p-{campo}">{lengua.t(etiqueta)}</label>
    <input
      id="p-{campo}"
      class="caja"
      type={o.type ?? 'text'}
      inputmode={o.inputmode}
      autocomplete={o.autocomplete}
      maxlength={o.maxlength}
      bind:value={f[campo]}
      aria-invalid={!!falla(campo)}
      aria-describedby="p-{campo}-n"
    />
    {#if falla(campo)}<p id="p-{campo}-n" class="falla">{falla(campo)}</p>{:else if o.ayuda}<p id="p-{campo}-n" class="ayuda">{o.ayuda}</p>{/if}
  </div>
{/snippet}

<style>
  .seccion {
    min-width: 0;
  }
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
  .progreso span {
    display: block;
    width: 40%;
    height: 100%;
    border-radius: 999px;
    background: var(--color-flota);
    animation: avanza 1.2s ease-in-out infinite;
  }
  @keyframes avanza {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .progreso span {
      animation: none;
      width: 100%;
      opacity: 0.6;
    }
  }
</style>
