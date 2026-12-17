<script lang="ts">
  /**
   * Modificar un viaje comprado en línea: cambiar la hora, la ruta o el
   * asiento (también de clase) de cada asiento y agregar asientos. No se
   * quitan asientos. Antes de confirmar se cotiza: si cuesta (asiento más
   * caro, asientos nuevos, penalización) se paga con tarjeta y 3-D Secure;
   * si baja de precio, la diferencia no se devuelve.
   */
  import { onMount } from 'svelte'
  import { beforeNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import * as api from '#lib/dominio/api.ts'
  import { guardarLlave, leerLlave } from '#lib/dominio/llave.ts'
  import { diaISO, fechaCorta, hora, quetzales } from '#lib/dominio/modelo.ts'
  import { pedidoDeModificacion, tomadosEnModificacion, type AsientoDestino } from '#lib/dominio/modificacion.ts'
  import { cargarHuella, datosNavegador, recolectarDispositivo } from '#lib/dominio/tresDs.ts'
  import type { BoletoViaje, CobroModificacion, CotizacionModificacion, PoliticaModificacion, ResultadoModificacion, ViajeComprado } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Dialogo from '#lib/modificar/Dialogo.svelte'
  import SelectorAsientoViaje from '#lib/modificar/SelectorAsientoViaje.svelte'
  import CamposTarjeta from '#lib/pago/CamposTarjeta.svelte'
  import DesafioBanco from '#lib/pago/DesafioBanco.svelte'
  import Procesando from '#lib/pago/Procesando.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const lengua = usarIdioma()
  const id = $derived(Number(page.params.viaje))
  const fechaHora = (iso: string) => `${fechaCorta(iso, lengua.region)}, ${hora(iso, lengua.region)}`

  let cargando = $state(true)
  let viaje = $state<ViajeComprado | null>(null)
  let politica = $state<PoliticaModificacion | null>(null)
  let error = $state<{ titulo: string; detalle?: string | null } | null>(null)

  /** Lo que el cliente va armando: a dónde pasa cada boleto y los asientos que agrega. */
  let cambios = $state<Record<number, AsientoDestino>>({})
  let nuevos = $state<AsientoDestino[]>([])
  const hayCambios = $derived(Object.keys(cambios).length > 0 || nuevos.length > 0)
  const tomados = $derived(tomadosEnModificacion(Object.values(cambios), nuevos))

  let cotizacion = $state<CotizacionModificacion | null>(null)
  let cotizando = $state(false)
  let confirmando = $state(false)
  const ocupado = $derived(cotizando || confirmando)
  let resultado = $state<Extract<ResultadoModificacion, { estado: 'completado' }> | null>(null)
  let intentado = $state(false)
  let campos = $state<CamposTarjeta | null>(null)
  let desafio = $state<{ url: string; campos: Record<string, string>; ancho: string; alto: string; fin: (d: Record<string, string> | null) => void } | null>(null)

  const restantes = (b: BoletoViaje) => Math.max(0, (politica?.modificacionesPorAsiento ?? 0) - b.modificaciones)

  // Selector de salida y asiento: para un boleto que cambia o para un asiento nuevo.
  type Edicion = { tipo: 'cambio'; boleto: BoletoViaje } | { tipo: 'nuevo' }
  let edicion = $state<Edicion | null>(null)
  let abierto = $state(false)
  let vuelta = $state(0)
  const tituloSelector = $derived(
    edicion?.tipo === 'cambio' ? lengua.t('modificar.cambiarAsiento', { numero: edicion.boleto.asiento }) : lengua.t('modificar.agregar'),
  )
  /** Punto de partida: la ruta y el día del asiento que cambia (o los del viaje). */
  const partida = $derived.by(() => {
    const b = edicion?.tipo === 'cambio' ? edicion.boleto : viaje?.boletos[0]
    return b ? { origen: b.trayecto.origen.id, destino: b.trayecto.destino.id, dia: diaISO(new Date(b.salida.salidaOrigen)) } : null
  })

  function abrir(e: Edicion) {
    edicion = e
    vuelta++
    abierto = true
  }
  function elegir(a: AsientoDestino) {
    if (!edicion) return
    if (edicion.tipo === 'cambio') cambios[edicion.boleto.id] = a
    else nuevos = [...nuevos, a]
    abierto = false
    cotizacion = null
    error = null
  }
  function deshacer(boleto: number) {
    delete cambios[boleto]
    cotizacion = null
  }
  function quitarNuevo(i: number) {
    nuevos = nuevos.filter((_, j) => j !== i)
    cotizacion = null
  }

  function avisarSalida(e: BeforeUnloadEvent) {
    if (confirmando) e.preventDefault()
  }
  beforeNavigate(({ cancel }) => {
    if (confirmando) cancel()
  })

  onMount(() => {
    window.addEventListener('beforeunload', avisarSalida)
    void cargar()
    return () => window.removeEventListener('beforeunload', avisarSalida)
  })

  async function cargar() {
    const llave = leerLlave()
    try {
      if (!llave) return
      const r = await api.misCompras(llave)
      guardarLlave(r.llave)
      politica = r.politica
      const v = r.futuros.find((x) => x.id === id) ?? null
      if (v && !v.editable) error = { titulo: v.motivo ?? '' }
      viaje = v?.editable ? v : null
    } catch (e) {
      if (e instanceof api.ErrorPublico && e.estado === 401) guardarLlave(null)
      error = lengua.error(e)
    } finally {
      cargando = false
    }
  }

  const fallo = (e: unknown) => (error = e instanceof api.ErrorPublico ? lengua.error(e) : { titulo: e instanceof Error ? e.message : String(e) })

  async function cotizar() {
    const llave = leerLlave()
    if (!llave || !viaje) return
    cotizando = true
    error = null
    try {
      cotizacion = await api.cotizarModificacion(llave, viaje.id, pedidoDeModificacion(cambios, nuevos))
      requestAnimationFrame(() => document.getElementById('resumen-cambios')?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
    } catch (e) {
      fallo(e)
    } finally {
      cotizando = false
    }
  }

  function desafiar(url: string, c: Record<string, string>, ancho: string, alto: string) {
    return new Promise<Record<string, string> | null>((resolve) => {
      desafio = { url, campos: c, ancho, alto, fin: (d) => ((desafio = null), resolve(d)) }
    })
  }

  async function confirmar(e: SubmitEvent) {
    e.preventDefault()
    const llave = leerLlave()
    const c = cotizacion
    if (!llave || !viaje || !c) return
    if (c.requierePago) {
      intentado = true
      if (!campos?.validar()) {
        error = { titulo: lengua.t('pago.revise') }
        requestAnimationFrame(() => document.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
        return
      }
    }
    confirmando = true
    error = null
    const pedido = pedidoDeModificacion(cambios, nuevos)
    const viajeId = viaje.id
    try {
      let cobro: CobroModificacion | undefined
      if (c.requierePago && campos) {
        // Referencia del cobro: con ella el banco arma la huella del dispositivo antes de cobrar.
        const token = crypto.randomUUID()
        const h = await api.huellaModificacion(llave, viajeId, token).catch(() => null)
        if (h?.script) cargarHuella(h.script)
        cobro = { token, ...campos.datos(), navegador: datosNavegador() }
      }
      let r = await api.modificar(llave, viajeId, pedido, cobro)
      // Pasos de 3-D Secure hasta que el banco apruebe (los rechazos llegan como error).
      for (let paso = 0; r.estado !== 'completado'; paso++) {
        if (paso > 4 || !cobro) throw new Error(lengua.t('pago.sinFin'))
        let continuar: Record<string, string> = {}
        if (r.estado === 'dispositivo') await recolectarDispositivo(r.url, r.campos, r.origenes)
        else {
          const respuesta = await desafiar(r.url, r.campos, r.ancho, r.alto)
          if (respuesta === null) throw new Error(lengua.t('pago.cancelado'))
          continuar = respuesta
        }
        r = await api.modificar(llave, viajeId, pedido, { ...cobro, token: r.token, continuar })
      }
      resultado = r
      campos?.limpiar()
      scrollTo({ top: 0 })
    } catch (e) {
      fallo(e)
      // Lo cotizado pudo cambiar (precio, asiento tomado): se revisa de nuevo.
      if (e instanceof api.ErrorPublico && ['asientos_no_disponibles', 'precio_cambiado', 'reembolsado', 'modificacion_cerrada'].includes(e.codigo)) cotizacion = null
    } finally {
      desafio = null
      confirmando = false
    }
  }

  const [antesTerminos, despuesTerminos] = $derived(lengua.t('modificar.aceptaTerminos').split('{terminos}'))
</script>

<Cabeza pagina="misCompras" />

<div class="contenedor flex max-w-3xl flex-col gap-6 py-8 md:py-12">
  <a href={lengua.ruta('mis-compras')} class="btn btn-texto self-start"><Icono nombre="flecha-izq" tam={18} />{lengua.t('misCompras.titulo')}</a>

  {#if cargando}
    <div class="h-80 animate-pulse rounded-2xl bg-cielo" role="status" aria-label={lengua.t('comun.cargando')}></div>
  {:else if resultado}
    <section class="boleto flex flex-col gap-4 p-6">
      <div class="flex items-start gap-4">
        <span class="grid size-12 shrink-0 place-items-center rounded-full bg-peten-suave text-peten"><Icono nombre="bien" tam={26} /></span>
        <div class="flex flex-col gap-1">
          <h1 class="text-2xl font-bold text-flota">{lengua.t('modificar.listo')}</h1>
          <p class="text-grava">{lengua.t('modificar.listoTexto')}</p>
          {#if resultado.cobrado.centavos > 0}<p class="text-sm">{lengua.t('modificar.cobrado', { monto: resultado.cobrado.texto })}</p>{/if}
          {#if resultado.refacturada}
            <p class="text-sm">{lengua.t('modificar.refacturada')}</p>
          {:else if resultado.errorFactura}
            <p class="aviso aviso-atencion mt-1 text-sm">{lengua.t('modificar.facturaPendiente')}</p>
          {/if}
        </div>
      </div>
      <a href={lengua.ruta('mis-compras')} class="btn btn-flota self-start">{lengua.t('modificar.verCompras')}</a>
    </section>
  {:else if !viaje}
    <section class="flex flex-col items-center gap-4 rounded-2xl bg-cielo px-6 py-10 text-center">
      <Icono nombre="alerta" tam={36} class="text-aviso" />
      <p class="font-medium">{error?.titulo || lengua.t('modificar.noDisponible')}</p>
      <a href={lengua.ruta('mis-compras')} class="btn btn-flota">{lengua.t('misCompras.titulo')}</a>
    </section>
  {:else}
    <header class="flex flex-col gap-2">
      <h1 class="text-3xl font-bold text-flota">{lengua.t('modificar.titulo')}</h1>
      <p class="flex flex-wrap items-center gap-x-2 text-lg font-semibold">
        {viaje.origen}<Icono nombre="flecha-der" tam={18} class="text-grava" />{viaje.destino}
        <span class="text-sm font-normal text-grava">ID <span class="cifras">{viaje.codigoBarras}</span></span>
      </p>
      {#if viaje.limiteModificacion}<p class="text-sm text-grava">{lengua.t('misCompras.hasta', { fecha: fechaHora(viaje.limiteModificacion) })}</p>{/if}
    </header>

    <section class="flex flex-col gap-3" aria-labelledby="sus-asientos">
      <h2 id="sus-asientos" class="text-lg font-semibold">{lengua.t('modificar.susAsientos')}</h2>
      <ul class="flex flex-col gap-3">
        {#each viaje.boletos as b (b.id)}
          {@const nuevo = cambios[b.id]}
          <li class="boleto flex flex-col gap-3 p-4">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-col gap-0.5" class:text-grava={!!nuevo}>
                <p class="flex flex-wrap items-baseline gap-x-2 font-semibold">
                  <span class="hora text-2xl" class:text-flota={!nuevo}>{b.asiento}</span>
                  <span>{lengua.t('modificar.clase', { clase: b.clase })}</span>
                  {#if b.precio}<span class="cifras text-sm font-normal text-grava">{b.precio.texto}</span>{/if}
                </p>
                <p class="text-sm" class:line-through={!!nuevo} class:text-grava={!nuevo}>
                  {b.trayecto.origen.nombre} – {b.trayecto.destino.nombre}, {fechaHora(b.salida.salidaOrigen)}
                </p>
              </div>
              {#if !nuevo}
                <button type="button" class="btn btn-linea" disabled={!b.modificable || ocupado} onclick={() => abrir({ tipo: 'cambio', boleto: b })}>
                  <Icono nombre="editar" tam={18} />{lengua.t('modificar.cambiar')}
                </button>
              {/if}
            </div>
            {#if !b.modificable && b.motivo}
              <p class="text-xs text-grava">{b.motivo}</p>
            {:else if !nuevo}
              <p class="text-xs text-grava">{lengua.t('modificar.restantes', restantes(b))}</p>
            {/if}
            {#if nuevo}
              <div class="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-flota-suave px-3 py-2">
                <div class="flex items-start gap-2">
                  <Icono nombre="flecha-der" tam={18} class="mt-0.5 text-flota" />
                  <div>
                    <p class="font-semibold text-flota">{lengua.t('pago.asiento', { numero: nuevo.numero })}, {lengua.t('modificar.clase', { clase: nuevo.clase })}</p>
                    <p class="text-sm">{nuevo.origen} – {nuevo.destino}, {fechaHora(nuevo.hora)}</p>
                  </div>
                </div>
                <button type="button" class="btn btn-texto" disabled={ocupado} onclick={() => deshacer(b.id)}>{lengua.t('modificar.deshacer')}</button>
              </div>
            {/if}
          </li>
        {/each}
        {#each nuevos as n, i (`${n.salida}-${n.asiento}`)}
          <li class="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-dashed border-peten/50 bg-peten-suave p-4">
            <div class="flex items-start gap-2">
              <Icono nombre="mas" tam={18} class="mt-0.5 text-peten" />
              <div>
                <p class="font-semibold">
                  {lengua.t('pago.asiento', { numero: n.numero })}, {lengua.t('modificar.clase', { clase: n.clase })}
                  <span class="cifras ml-1 font-normal">{quetzales(n.centavos, lengua.region)}</span>
                </p>
                <p class="text-sm">{n.origen} – {n.destino}, {fechaHora(n.hora)}</p>
              </div>
            </div>
            <button type="button" class="btn btn-texto" disabled={ocupado} onclick={() => quitarNuevo(i)}>{lengua.t('modificar.quitar')}</button>
          </li>
        {/each}
      </ul>
      <button type="button" class="btn btn-linea self-start" disabled={ocupado} onclick={() => abrir({ tipo: 'nuevo' })}>
        <Icono nombre="mas" tam={18} />{lengua.t('modificar.agregar')}
      </button>
      <p class="text-xs text-grava">{lengua.t('modificar.sinQuitar')}</p>
    </section>

    {#if error && !cotizacion}
      <div class="aviso aviso-error" role="alert">
        <p>{error.titulo}</p>
        {#if error.detalle}<p class="mt-1 text-sm opacity-90">{error.detalle}</p>{/if}
      </div>
    {/if}

    {#if !cotizacion}
      <button type="button" class="btn btn-compra self-start" disabled={!hayCambios || cotizando} onclick={cotizar}>
        {cotizando ? lengua.t('comun.cargando') : lengua.t('modificar.revisar')}
      </button>
    {:else}
      <section id="resumen-cambios" class="boleto flex scroll-mt-24 flex-col gap-4 p-5" aria-labelledby="resumen-titulo">
        <h2 id="resumen-titulo" class="text-lg font-semibold">{lengua.t('modificar.resumen')}</h2>
        <ul class="flex flex-col gap-3 text-sm">
          {#each cotizacion.cambios as c (c.boleto)}
            <li class="flex flex-col gap-0.5">
              <div class="flex flex-wrap items-baseline justify-between gap-x-4">
                <span>
                  {lengua.t('modificar.lineaCambio', { de: c.desde.asiento, a: c.hacia.asiento })}
                  <span class="cifras text-grava">({c.pagado.texto} a {c.nuevo.texto})</span>
                </span>
                <span class="cifras font-medium">{c.sinReembolso ? lengua.t('modificar.sinDevolucion') : c.diferencia.texto}</span>
              </div>
              {#if c.sinReembolso}
                <span class="text-xs text-aviso">{lengua.t('modificar.avisoMenorPrecio', { monto: c.sinReembolso.texto })}</span>
              {:else if c.diferencia.centavos > 0}
                <span class="text-xs text-grava">{lengua.t('modificar.avisoMayorPrecio', { monto: c.diferencia.texto })}</span>
              {/if}
            </li>
          {/each}
          {#each cotizacion.nuevos as n (`${n.salida}-${n.asientoId}`)}
            <li class="flex flex-wrap items-baseline justify-between gap-x-4">
              <span>{lengua.t('modificar.lineaNuevo', { numero: n.asiento })}</span><span class="cifras font-medium">{n.precio.texto}</span>
            </li>
          {/each}
          {#if cotizacion.penalizacion.centavos > 0}
            <li class="flex flex-wrap items-baseline justify-between gap-x-4">
              <span>{lengua.t('modificar.penalizacion')}</span><span class="cifras font-medium">{cotizacion.penalizacion.texto}</span>
            </li>
          {/if}
        </ul>
        <div class="perforacion"></div>
        <p class="flex items-baseline justify-between gap-4 font-bold">
          <span>{lengua.t('modificar.total')}</span><span class="hora text-2xl text-flota">{cotizacion.total.texto}</span>
        </p>
        <p class="text-xs text-grava">{lengua.t('modificar.avisoFactura')}</p>
      </section>

      <form novalidate class="flex flex-col gap-6" onsubmit={confirmar}>
        {#if cotizacion.requierePago}
          <fieldset class="min-w-0">
            <legend class="mb-3 flex items-center gap-2 text-lg font-bold text-flota"><Icono nombre="tarjeta" tam={20} />{lengua.t('pago.tarjeta')}</legend>
            <CamposTarjeta bind:this={campos} {intentado} prefijo="m" />
          </fieldset>
        {/if}

        {#if error}
          <div class="aviso aviso-error" role="alert">
            <p>{error.titulo}</p>
            {#if error.detalle}<p class="mt-1 text-sm opacity-90">{error.detalle}</p>{/if}
          </div>
        {/if}

        <p class="text-sm text-grava">
          {antesTerminos}<a href={lengua.ruta('politicas')} target="_blank" class="font-semibold text-flota underline underline-offset-2">{lengua.t('pago.terminos')}</a>{despuesTerminos}
        </p>
        <div class="flex flex-col gap-3 sm:flex-row">
          <button type="submit" class="btn btn-compra" disabled={confirmando}>
            <Icono nombre={cotizacion.requierePago ? 'candado' : 'bien'} tam={18} />
            {cotizacion.requierePago ? lengua.t('modificar.pagar', { total: cotizacion.total.texto }) : lengua.t('modificar.confirmar')}
          </button>
          <button type="button" class="btn btn-linea" disabled={confirmando} onclick={() => (cotizacion = null)}>{lengua.t('modificar.seguirEditando')}</button>
        </div>
      </form>
    {/if}
  {/if}
</div>

<Dialogo bind:abierto titulo={tituloSelector}>
  {#if partida}
    {#key vuelta}
      <SelectorAsientoViaje origen={partida.origen} destino={partida.destino} dia={partida.dia} {tomados} alElegir={elegir} />
    {/key}
  {/if}
</Dialogo>

{#if confirmando && !desafio}<Procesando texto={lengua.t('modificar.aplicando')} />{/if}
{#if desafio}
  <DesafioBanco url={desafio.url} campos={desafio.campos} ancho={desafio.ancho} alto={desafio.alto} alTerminar={desafio.fin} />
{/if}
