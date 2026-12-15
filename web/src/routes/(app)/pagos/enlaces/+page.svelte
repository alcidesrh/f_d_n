<script lang="ts">
  /**
   * Cobros por enlace (`pago.enlace`): un enlace público de un solo pago con
   * tarjeta a la empresa elegida (Rosita por defecto), válido por el margen
   * elegido y, con «Crear factura», a nombre del titular (CF por defecto; no
   * se guarda como cliente). Quien lo abre escribe el monto y el concepto.
   * Abajo, los últimos enlaces de la empresa: copiar, anular o reintentar la
   * factura.
   */
  import { onDestroy, onMount, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { ESTADOS_ENLACE, ESTADOS_INTENTO, formularioInicial, NOMBRE_CF, problemaDelFormulario, solicitudEnlace } from '#lib/dominio/pago/enlaces.ts'
  import type { EnlaceCobro, OpcionesEnlaces } from '#lib/dominio/pago/tipos.ts'
  import { nitValido, normalizarNit } from '#lib/dominio/venta/nit.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { anularEnlace, consultarNitEnlace, facturarEnlace, fetchEnlaces, fetchOpcionesEnlaces, generarEnlace } from '#lib/pago/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  type EstadoNit = 'cf' | 'buscando' | 'encontrado' | 'inexistente' | 'sin_respuesta'
  const AYUDA_NIT: Record<EstadoNit, string> = {
    cf: 'CF es consumidor final.',
    buscando: 'Buscando en la SAT…',
    encontrado: 'Encontrado en la SAT.',
    inexistente: 'La SAT no lo reconoce.',
    sin_respuesta: 'La SAT no respondió: se usa el nombre escrito.',
  }

  let opciones = $state.raw<OpcionesEnlaces | null>(null)
  let errorOpciones = $state<string | null>(null)
  let form = $state(formularioInicial())
  let generando = $state(false)
  let nuevo = $state.raw<EnlaceCobro | null>(null)
  let enlaces = $state.raw<EnlaceCobro[] | null>(null)
  let cargando = $state(false)
  let errorLista = $state<string | null>(null)
  let ocupado = $state<number | null>(null)
  let copiado = $state<number | null>(null)
  let porAnular = $state.raw<EnlaceCobro | null>(null)
  let consulta = $state<{ nit: string; estado: EstadoNit }>({ nit: 'CF', estado: 'cf' })

  const problema = $derived(problemaDelFormulario(form))
  const nombreEmpresa = $derived(opciones?.empresas.find((e) => e.id === form.empresa)?.nombre ?? '')
  const nitAceptable = $derived(nitValido(form.nit))
  const nitNormal = $derived(normalizarNit(form.nit))

  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

  /** «en 1 hora», «en 3 días»: lo que va a durar si se genera ahora. */
  const vencimiento = $derived.by(() => {
    const unidad = opciones?.unidades.find((u) => u.value === form.unidad)?.label.toLowerCase() ?? ''
    const n = form.cantidad ?? 0
    return `en ${n} ${n === 1 ? unidad.replace(/es$|s$/, '') : unidad}`
  })

  // NIT del titular: con uno válido se busca la razón social en la SAT; el nombre del NIT anterior ya no aplica.
  let esperaNit: ReturnType<typeof setTimeout> | undefined
  $effect(() => {
    const nit = nitNormal
    untrack(() => {
      if (nit === consulta.nit) return
      clearTimeout(esperaNit)
      if (consulta.estado === 'encontrado' || (nit !== 'CF' && form.nombre === NOMBRE_CF)) form.nombre = ''
      if (nit === 'CF' && !form.nombre.trim()) form.nombre = NOMBRE_CF
      consulta = { nit, estado: 'cf' }
      if (nit !== 'CF' && nitValido(nit)) esperaNit = setTimeout(() => buscarNit(nit), 400)
    })
  })
  onDestroy(() => clearTimeout(esperaNit))

  async function buscarNit(nit: string) {
    consulta.estado = 'buscando'
    try {
      const r = await consultarNitEnlace(nit)
      if (consulta.nit !== nit) return
      consulta.estado = 'encontrado'
      form.nombre = r.nombre
    } catch (e) {
      if (consulta.nit !== nit) return
      consulta.estado = e instanceof HttpError && e.status === 404 ? 'inexistente' : 'sin_respuesta'
    }
  }

  async function cargar() {
    const empresa = form.empresa
    if (empresa === null) return
    cargando = true
    errorLista = null
    try {
      const r = await fetchEnlaces(empresa)
      if (form.empresa === empresa) enlaces = r.items
    } catch (e) {
      errorLista = textoDeError(e)
    } finally {
      cargando = false
    }
  }

  $effect(() => {
    void form.empresa
    untrack(() => {
      enlaces = null
      nuevo = null
      void cargar()
    })
  })

  async function generar() {
    if (problema) return
    generando = true
    try {
      const e = await generarEnlace(solicitudEnlace(form))
      nuevo = e
      await copiar(e, true)
      void cargar()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      generando = false
    }
  }

  async function copiar(enlace: EnlaceCobro, silencio = false) {
    try {
      await navigator.clipboard.writeText(enlace.url)
      copiado = enlace.id
      setTimeout(() => (copiado = copiado === enlace.id ? null : copiado), 1500)
    } catch {
      if (!silencio) avisos.error('No se pudo copiar: selecciónelo a mano.')
    }
  }

  async function actuar(enlace: EnlaceCobro, accion: (id: number) => Promise<EnlaceCobro>, aviso: string) {
    ocupado = enlace.id
    try {
      const fila = await accion(enlace.id)
      enlaces = (enlaces ?? []).map((e) => (e.id === fila.id ? fila : e))
      if (nuevo?.id === fila.id) nuevo = fila.estado === 'vigente' ? fila : null
      avisos.exito(aviso)
    } catch (e) {
      avisos.error(textoDeError(e))
      void cargar()
    } finally {
      ocupado = null
      porAnular = null
    }
  }

  /** Debajo del estado: hasta cuándo vale, cuándo venció o se anuló, o cuándo se pagó. */
  function detalleEstado(e: EnlaceCobro): string {
    switch (e.estado) {
      case 'vigente': return `Hasta el ${fechaHora(e.expira)}`
      case 'vencido': return `Venció el ${fechaHora(e.expira)}`
      case 'anulado': return [e.anuladoPor, e.anulado ? fechaHora(e.anulado) : null].filter(Boolean).join(', ')
      case 'pagado': return e.pago ? fechaHora(e.pago.fecha) : ''
    }
  }

  const RIEL = { vigente: 'bg-jade', pagado: 'bg-linea-2', vencido: 'bg-linea', anulado: 'bg-linea' } as const

  onMount(async () => {
    try {
      const r = await fetchOpcionesEnlaces()
      opciones = r
      form = formularioInicial(r.predeterminada)
    } catch (e) {
      errorOpciones = textoDeError(e)
    }
  })
</script>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <p class="max-w-prose text-sm text-tinta-2">Un enlace para que alguien pague con tarjeta a una empresa, sin boletos. Quien lo abre escribe cuánto y por qué, y se paga una sola vez.</p>

  {#if errorOpciones}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorOpciones}</p>
  {:else if !opciones}
    <div class="h-44 animate-pulse rounded-lg bg-realce"></div>
  {:else if !opciones.empresas.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No tiene empresas a su alcance para generar enlaces.</p>
  {:else}
    <form class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-4" onsubmit={(e) => { e.preventDefault(); void generar() }}>
      <div class="grid grid-cols-1 gap-3 @lg:grid-cols-[minmax(12rem,1fr)_auto]">
        <Campo etiqueta="Empresa que cobra" para="enlace-empresa">
          <select id="enlace-empresa" class={seleccion} bind:value={form.empresa}>
            {#each opciones.empresas as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
          </select>
        </Campo>
        <fieldset class="flex flex-col gap-1.5">
          <legend class="mb-1.5 text-sm font-medium">El enlace vale por</legend>
          <div class="flex gap-2">
            <input type="number" min="1" step="1" inputmode="numeric" class="{control} w-20 text-center tabular-nums" aria-label="Cantidad" bind:value={form.cantidad} />
            <select class="{seleccion} w-32" aria-label="Unidad" bind:value={form.unidad}>
              {#each opciones.unidades as u (u.value)}<option value={u.value}>{u.label}</option>{/each}
            </select>
          </div>
        </fieldset>
      </div>

      <Interruptor activo={form.facturar} oncambio={(v) => (form.facturar = v)}>Crear factura</Interruptor>

      {#if form.facturar}
        <div class="grid grid-cols-1 gap-3 @lg:grid-cols-[11rem_minmax(0,1fr)_minmax(0,1fr)]">
          <Campo etiqueta="NIT" para="enlace-nit" ayuda={AYUDA_NIT[consulta.estado]} error={nitAceptable ? undefined : 'NIT no válido'}>
            <input id="enlace-nit" class="{control} uppercase" bind:value={form.nit} placeholder="CF" autocomplete="off" aria-invalid={!nitAceptable} />
          </Campo>
          <Campo etiqueta="Nombre en la factura" para="enlace-nombre"
            ayuda={consulta.estado === 'encontrado' ? 'El que registra la SAT para ese NIT.' : consulta.nit === 'CF' ? 'Si no se escribe, consumidor final.' : 'El nombre o la razón social del titular.'}>
            <input id="enlace-nombre" class={control} bind:value={form.nombre} readonly={consulta.estado === 'encontrado'} maxlength="255" />
          </Campo>
          <Campo etiqueta="Correo para la factura" para="enlace-correo" ayuda="Opcional">
            <input id="enlace-correo" type="email" inputmode="email" class={control} bind:value={form.correo} maxlength="180" />
          </Campo>
        </div>
        {#if consulta.estado === 'inexistente'}
          <p class="rounded-md bg-ambar-suave px-3 py-2 text-sm text-ambar">La SAT no reconoce ese NIT. Revíselo o use CF.</p>
        {/if}
      {/if}

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
        <span class="text-sm {problema ? 'text-rojo' : 'text-tinta-2'}">{problema ?? `Vencerá ${vencimiento}.`}</span>
        <Boton type="submit" variante="principal" icono="add-link" ocupado={generando} disabled={!!problema || consulta.estado === 'buscando' || consulta.estado === 'inexistente'}>Generar enlace</Boton>
      </div>
    </form>

    {#if nuevo}
      <div class="flex flex-col gap-3 rounded-lg bg-jade-suave p-4" role="status">
        <p class="font-medium text-jade">
          Enlace listo{copiado === nuevo.id ? ' y copiado' : ''}. Vale hasta el {fechaHora(nuevo.expira)}{nuevo.factura ? `, con factura a ${nuevo.factura.nombre} (${nuevo.factura.nit})` : ', sin factura'}.
        </p>
        <div class="flex gap-2">
          <input class="{control} min-w-0 flex-1 font-mono text-xs" readonly value={nuevo.url} aria-label="Enlace de cobro" onfocus={(e) => e.currentTarget.select()} />
          <Boton icono="content-copy-outline" onclick={() => copiar(nuevo!)}>{copiado === nuevo.id ? 'Copiado' : 'Copiar'}</Boton>
        </div>
      </div>
    {/if}

    <section class="flex flex-col gap-3" aria-label="Enlaces generados">
      <div class="flex items-center justify-between gap-2">
        <h2 class="font-semibold">Últimos enlaces de {nombreEmpresa}</h2>
        <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" title="Actualizar" onclick={cargar} />
      </div>
      {#if errorLista}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorLista}</p>
      {:else if !enlaces}
        <div class="h-32 animate-pulse rounded-lg bg-realce"></div>
      {:else if !enlaces.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Todavía no hay enlaces de esta empresa.</p>
      {:else}
        <ul class="flex flex-col gap-2">
          {#each enlaces as e (e.id)}
            {@const est = ESTADOS_ENLACE[e.estado]}
            <li class="relative overflow-hidden rounded-lg border border-linea bg-papel py-3 pr-3 pl-5">
              <span class="absolute inset-y-0 left-0 w-1 {RIEL[e.estado]}"></span>
              <div class="grid grid-cols-1 gap-3 @2xl:grid-cols-[11rem_minmax(0,1fr)_minmax(0,0.8fr)_auto] @2xl:items-start">
                <div>
                  <Pastilla etiqueta={est.etiqueta} severidad={est.severidad} />
                  <p class="mt-1 text-xs text-tinta-3">{detalleEstado(e)}</p>
                </div>

                <div class="min-w-0 text-sm">
                  {#if e.pago}
                    <p><span class="font-semibold tabular-nums">{e.pago.monto.texto}</span> <span class="text-tinta-2">{e.pago.concepto}</span></p>
                    <p class="text-xs text-tinta-3">{e.pago.pagador}, {e.pago.tarjeta}{#if e.estado === 'pagado' && e.pago.autorizacion}, autorización {e.pago.autorizacion}{/if}</p>
                    {#if e.pago.estado !== 'aprobado'}
                      <p class="mt-0.5 text-xs {e.pago.estado === 'reembolso_pendiente' ? 'text-rojo' : 'text-tinta-2'}">Último intento: {ESTADOS_INTENTO[e.pago.estado]}{e.pago.mensaje ? `. ${e.pago.mensaje}` : ''}</p>
                    {/if}
                  {:else}
                    <p class="text-xs text-tinta-3">Sin intentos de pago</p>
                  {/if}
                  <p class="mt-1 text-xs text-tinta-3">Generado el {fechaHora(e.creado)}{e.creadoPor ? ` por ${e.creadoPor}` : ''}, vale por {e.vigencia}</p>
                </div>

                <div class="min-w-0 text-sm">
                  {#if e.factura}
                    <p class="truncate">{e.factura.nombre}</p>
                    <p class="text-xs text-tinta-3">NIT {e.factura.nit}{#if e.factura.estado === 'certificada'}, factura {e.factura.serie}-{e.factura.numero}{/if}</p>
                    {#if e.factura.estado === 'pendiente'}
                      <p class="text-xs text-ambar">Factura pendiente{e.factura.error ? `: ${e.factura.error}` : ' de certificar'}</p>
                    {/if}
                  {:else}
                    <p class="text-xs text-tinta-3">Sin factura</p>
                  {/if}
                </div>

                <div class="flex flex-wrap justify-end gap-1">
                  {#if e.estado === 'vigente'}
                    <Boton variante="quieto" tam="sm" icono="content-copy-outline" onclick={() => copiar(e)}>{copiado === e.id ? 'Copiado' : 'Copiar'}</Boton>
                  {/if}
                  {#if e.factura?.pdf}
                    <a href={e.factura.pdf} target="_blank" rel="noopener" class="inline-flex h-8 items-center gap-2 rounded-md px-2.5 text-sm font-medium text-tinta-2 hover:bg-realce hover:text-tinta"><Icono nombre="receipt-long-outline" tam={18} />Factura</a>
                  {/if}
                  {#if e.factura?.estado === 'pendiente' && e.estado === 'pagado'}
                    <Boton variante="normal" tam="sm" icono="refresh" ocupado={ocupado === e.id} onclick={() => actuar(e, facturarEnlace, 'Factura certificada')}>Reintentar factura</Boton>
                  {/if}
                  {#if e.estado === 'vigente'}
                    <Boton variante="quieto" tam="sm" icono="block" class="text-rojo hover:text-rojo" ocupado={ocupado === e.id} onclick={() => (porAnular = e)}>Anular</Boton>
                  {/if}
                </div>
              </div>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</div>

{#if porAnular}
  <Confirmar titulo="Anular el enlace" accion="Anular" variante="peligro" ocupado={ocupado === porAnular.id} onaceptar={() => actuar(porAnular!, anularEnlace, 'Enlace anulado')} oncerrar={() => (porAnular = null)}>
    <p>Quien tenga el enlace ya no podrá pagarlo. No se puede deshacer.</p>
  </Confirmar>
{/if}
