<script lang="ts">
  /**
   * Una transacción con tarjeta: lo que dice la pasarela (pasos, 3-D Secure,
   * riesgo, relacionadas), la compra del sistema que la hizo, sus devoluciones
   * y, con `pago.reembolsar`, devolver hasta el tope que calcula el backend o
   * marcar «no salió» una devolución sin respuesta.
   */
  import { onDestroy } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { AUTENTICACION, comoQuedo, ESTADOS_REEMBOLSO, etiquetaEstado, etiquetaPago, marcableNoSalio, problemaDelMonto, quetzales, resolucion } from '#lib/dominio/pago/transacciones.ts'
  import type { DetalleTransaccion, EstadoTransaccion, Reembolso } from '#lib/dominio/pago/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { fetchTransaccion, marcarNoSalio, reembolsarTransaccion } from './api.ts'

  let { empresa, id, onabrir, ondevuelto }: { empresa: number; id: string; onabrir: (id: string) => void; ondevuelto?: () => void } = $props()

  const DEVOLUCIONES: EstadoTransaccion[] = ['anulacion', 'reembolso', 'reverso']

  let detalle = $state<DetalleTransaccion | null>(null)
  let cargando = $state(false)
  let error = $state<string | null>(null)
  let monto = $state<number | null>(null)
  let motivo = $state('')
  let enviando = $state(false)
  let confirmando = $state(false)
  /** La devolución sin respuesta que se está marcando como «no salió». */
  let marcando = $state<number | null>(null)
  let motivoNoSalio = $state('')
  let porMarcar = $state<Reembolso | null>(null)
  let ahora = $state(Date.now())
  const reloj = setInterval(() => (ahora = Date.now()), 30_000)
  onDestroy(() => clearInterval(reloj))

  const t = $derived(detalle?.transaccion ?? null)
  const topeCentavos = $derived(detalle?.tope?.monto.centavos ?? 0)
  const problema = $derived(problemaDelMonto(monto, topeCentavos) ?? (motivo.trim().length < 5 ? 'Escriba el motivo.' : null))
  const montoTexto = $derived(monto ? `Q ${quetzales(Math.round(monto * 100))}` : '')
  const esTotal = $derived(!!t?.monto && monto !== null && Math.round(monto * 100) === t.monto.centavos)

  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const hora = (iso: string) => new Intl.DateTimeFormat('es-GT', { hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

  async function cargar() {
    cargando = true
    error = null
    try {
      mostrar(await fetchTransaccion(empresa, id))
    } catch (e) {
      error = textoDeError(e)
    } finally {
      cargando = false
    }
  }

  function mostrar(d: DetalleTransaccion) {
    detalle = d
    monto = d.tope && d.tope.monto.centavos > 0 ? d.tope.monto.centavos / 100 : null
  }

  $effect(() => {
    void [empresa, id]
    void cargar()
  })

  async function devolver() {
    if (monto === null) return
    enviando = true
    try {
      const r = await reembolsarTransaccion(empresa, id, quetzales(Math.round(monto * 100)), motivo.trim())
      const quedo = comoQuedo(r.reembolso, r.detalle.reembolsos)
      const tipo = quedo.tipo === 'anulacion' ? 'Anulación' : 'Reembolso'
      if (quedo.estado === 'aprobado') avisos.exito(`${tipo} de ${quedo.monto.texto} aprobado.`)
      else if (quedo.estado === 'incierto') avisos.aviso(quedo.mensaje ?? 'La pasarela no respondió.')
      else avisos.error(`La pasarela no aceptó la devolución${quedo.mensaje ? `: ${quedo.mensaje}` : '.'}`)
      motivo = ''
      mostrar(r.detalle)
      ondevuelto?.()
    } catch (e) {
      avisos.error(textoDeError(e))
      void cargar()
    } finally {
      enviando = false
      confirmando = false
    }
  }

  async function noSalio() {
    const r = porMarcar
    if (!r) return
    enviando = true
    try {
      const res = await marcarNoSalio(empresa, id, r.id, motivoNoSalio.trim())
      if (res.reembolso.estado === 'aprobado') avisos.exito('La pasarela sí muestra la devolución: quedó aprobada.')
      else avisos.exito(`Marcada como «no salió»: ${res.reembolso.monto.texto} se puede volver a devolver.`)
      marcando = null
      mostrar(res.detalle)
      ondevuelto?.()
    } catch (e) {
      avisos.error(textoDeError(e))
      void cargar()
    } finally {
      enviando = false
      porMarcar = null
    }
  }
</script>

{#snippet dato(nombre: string, valor: string, clase = '')}
  <div class="min-w-0">
    <dt class="text-xs text-tinta-3">{nombre}</dt>
    <dd class="mt-0.5 {clase}">{valor}</dd>
  </div>
{/snippet}

<div class="flex flex-col gap-5 text-sm">
  {#if cargando && !detalle}
    <div class="h-48 animate-pulse rounded-lg bg-realce"></div>
  {:else if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
  {:else if detalle}
    {#if detalle.simulada}
      <p class="rounded-md bg-realce px-3 py-2 text-xs text-tinta-2">Pasarela simulada: estos datos salen del sistema, no de Cybersource.</p>
    {/if}

    {#if t}
      {@const e = etiquetaEstado(t.estado)}
      <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span class="text-2xl font-semibold tabular-nums">{t.monto?.texto ?? '—'}</span>
        <Pastilla etiqueta={e.etiqueta} severidad={e.severidad} />
        {#if t.fecha}<span class="text-tinta-2">{fechaHora(t.fecha)}</span>{/if}
      </div>
      <dl class="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {@render dato('Tarjeta', `${t.tarjeta.marca ?? '—'}${t.tarjeta.ultimos4 ? ` ···· ${t.tarjeta.ultimos4}` : ''}`)}
        {@render dato('Autorización', t.autorizacion || '—', 'font-mono')}
        {@render dato('3-D Secure', `${t.autenticacion ? AUTENTICACION[t.autenticacion] : '—'}${t.eci ? ` (ECI ${t.eci})` : ''}`)}
        {@render dato('Análisis de riesgo', `${t.riesgo?.decision ?? '—'}${t.riesgo?.puntaje ? `, puntaje ${t.riesgo.puntaje}` : ''}`)}
        {@render dato('Referencia', t.referencia || '—', 'font-mono text-xs break-all')}
        {@render dato('Id de la transacción', t.id, 'font-mono text-xs break-all')}
      </dl>

      {#if t.aplicaciones.length}
        <section>
          <h3 class="mb-2 font-semibold">Pasos en la pasarela</h3>
          <ol class="flex flex-col gap-1.5">
            {#each t.aplicaciones as a, i (i)}
              <li class="flex items-start gap-2">
                <Icono nombre={a.exito ? 'check-circle-outline' : 'cancel-outline'} tam={18} class={a.exito ? 'text-jade' : 'text-rojo'} />
                <span>{a.nombre}{#if a.motivo}<span class="ml-2 text-xs text-tinta-3">{a.motivo}</span>{/if}</span>
              </li>
            {/each}
          </ol>
        </section>
      {/if}

      {#if t.relacionadas.length}
        <section>
          <h3 class="mb-2 font-semibold">Relacionadas</h3>
          <ul class="flex flex-col gap-1.5">
            {#each t.relacionadas as r (r.id)}
              {@const er = etiquetaEstado(r.estado)}
              <li>
                <button type="button" onclick={() => onabrir(r.id)} class="flex w-full items-center gap-3 rounded-md border border-linea px-3 py-2 text-left hover:bg-realce">
                  <Pastilla etiqueta={er.etiqueta} severidad={er.severidad} />
                  <span class="tabular-nums">{r.monto?.texto ?? ''}</span>
                  <span class="text-xs text-tinta-3">{r.fecha ? fechaHora(r.fecha) : ''}</span>
                  <Icono nombre="chevron-right" class="ml-auto text-tinta-3" />
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/if}
    {:else}
      <div class="flex flex-wrap items-center justify-between gap-2 rounded-md bg-realce p-3">
        <p class="text-tinta-2">La pasarela todavía no la muestra: el detalle tarda unos minutos en aparecer.</p>
        <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} onclick={cargar}>Volver a consultar</Boton>
      </div>
    {/if}

    <section class="rounded-lg border border-linea p-4">
      <h3 class="mb-2 font-semibold">En el sistema</h3>
      {#if detalle.devolucion}
        {@const d = detalle.devolucion}
        <p>
          {d.tipo === 'anulacion' ? 'Anulación' : 'Reembolso'} pedido por {d.usuario?.nombre ?? 'el sistema'} el {fechaHora(d.creado)}{#if d.compra}, de la compra #{d.compra}{/if}: {d.motivo}
        </p>
        <button type="button" class="mt-1 text-jade underline underline-offset-2" onclick={() => onabrir(d.transaccion)}>Ver el cobro</button>
      {:else if !detalle.compra && t && DEVOLUCIONES.includes(t.estado)}
        <p class="text-tinta-2">Es una devolución que no se pidió desde el sistema (por ejemplo, desde el Business Center).</p>
      {:else if !detalle.compra}
        <p class="text-tinta-2">No es un cobro de una compra del sistema. Si hay que devolverlo, se hace en el Business Center.</p>
      {:else}
        {@const c = detalle.compra}
        {@const ep = etiquetaPago(c.estado)}
        <dl class="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {@render dato(c.tipo === 'compra' ? 'Compra' : 'Modificación de la compra', `#${c.id ?? '—'}${c.modificacion ? `, modificación #${c.modificacion}` : ''}`)}
          <div>
            <dt class="text-xs text-tinta-3">Estado del cobro</dt>
            <dd class="mt-0.5"><Pastilla etiqueta={ep.etiqueta} severidad={ep.severidad} /></dd>
          </div>
          {@render dato('Comprador', c.comprador ?? '—')}
          {@render dato('Correo', c.correo ?? '—', 'break-all')}
          {#each c.ventas as v (v.id)}
            <div class="sm:col-span-2">
              <dt class="text-xs text-tinta-3">Venta {v.codigo}</dt>
              <dd class="mt-0.5">{v.boletos} {v.boletos === 1 ? 'boleto' : 'boletos'}, {v.total.texto}{#if v.anulados}<span class="text-rojo">, {v.anulados} {v.anulados === 1 ? 'anulado' : 'anulados'}</span>{/if}</dd>
            </div>
          {/each}
        </dl>
        {#if c.mensaje}<p class="mt-3 text-xs text-tinta-2">{c.mensaje}</p>{/if}
      {/if}
    </section>

    {#if detalle.reembolsos.length}
      <section>
        <h3 class="mb-2 font-semibold">Devoluciones</h3>
        <ul class="flex flex-col gap-2">
          {#each detalle.reembolsos as r (r.id)}
            {@const er = ESTADOS_REEMBOLSO[r.estado]}
            <li class="relative overflow-hidden rounded-lg border border-linea py-3 pr-3 pl-4">
              <span class="absolute inset-y-0 left-0 w-1 {r.estado === 'aprobado' ? 'bg-jade' : r.estado === 'incierto' ? 'bg-ambar' : r.estado === 'rechazado' ? 'bg-rojo' : 'bg-linea-2'}"></span>
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{r.tipo === 'anulacion' ? 'Anulación' : 'Reembolso'} de {r.monto.texto}</span>
                <Pastilla etiqueta={er.etiqueta} severidad={er.severidad} />
              </div>
              <p class="mt-1 text-xs text-tinta-3">{fechaHora(r.creado)}, {r.usuario?.nombre ?? 'el sistema'}</p>
              <p class="mt-1">{r.motivo}</p>
              {#if r.resuelto}
                <p class="mt-1 text-xs">{resolucion(r)} <span class="text-tinta-3">({fechaHora(r.resuelto.fecha)})</span></p>
              {:else if r.mensaje}
                <p class="mt-1 text-xs text-tinta-2">{r.mensaje}</p>
              {/if}
              {#if r.referencia}<p class="mt-1 font-mono text-xs break-all text-tinta-3">{r.referencia}</p>{/if}

              {#if r.estado === 'incierto'}
                <div class="mt-3 flex flex-col gap-2 rounded-md bg-ambar-suave p-3 text-xs">
                  <p>No se sabe si el dinero salió, y mientras tanto el monto sigue apartado. Si la devolución aparece entre las relacionadas, queda aprobada sola al abrir este detalle.</p>
                  {#if marcando === r.id}
                    <div class="flex flex-col gap-2 sm:flex-row sm:items-end">
                      <Campo etiqueta="Por qué no salió" para="no-salio-{r.id}" class="flex-1">
                        <input id="no-salio-{r.id}" class={control} bind:value={motivoNoSalio} maxlength="300" placeholder="No aparece en el Business Center" disabled={enviando} />
                      </Campo>
                      <div class="flex justify-end gap-2">
                        <Boton variante="quieto" tam="sm" disabled={enviando} onclick={() => (marcando = null)}>Cancelar</Boton>
                        <Boton tam="sm" disabled={motivoNoSalio.trim().length < 5} onclick={() => (porMarcar = r)}>Marcar como no salió</Boton>
                      </div>
                    </div>
                  {:else}
                    <div class="flex flex-wrap items-center gap-2">
                      <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} onclick={cargar}>Volver a consultar</Boton>
                      {#if detalle.tope}
                        {#if marcableNoSalio(r, ahora)}
                          <Boton tam="sm" onclick={() => { marcando = r.id; motivoNoSalio = '' }}>No salió</Boton>
                        {:else if r.noSalioDesde}
                          <span class="text-tinta-2">Si no aparece, desde las {hora(r.noSalioDesde)} se puede marcar como «no salió».</span>
                        {/if}
                      {/if}
                    </div>
                  {/if}
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/if}

    {#if detalle.tope}
      <section class="flex flex-col gap-3 border-t border-linea pt-4">
        <h3 class="font-semibold">Devolver a la tarjeta</h3>
        <p class="text-tinta-2">
          {#if topeCentavos > 0}Se puede devolver hasta <strong class="text-tinta">{detalle.tope.monto.texto}</strong>. {/if}{detalle.tope.motivo}
        </p>
        {#if topeCentavos > 0}
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-[9rem_minmax(0,1fr)]">
            <Campo etiqueta="Monto (Q)" para="devolver-monto">
              <input id="devolver-monto" type="number" min="0" step="0.01" inputmode="decimal" class="{control} tabular-nums" bind:value={monto} disabled={enviando} />
            </Campo>
            <Campo etiqueta="Motivo" para="devolver-motivo">
              <input id="devolver-motivo" class={control} bind:value={motivo} maxlength="300" placeholder="Boletos anulados a pedido del cliente" disabled={enviando} />
            </Campo>
          </div>
          <div class="flex flex-wrap items-center justify-end gap-3">
            {#if problema}<span class="text-xs text-tinta-3">{problema}</span>{/if}
            <Boton variante="peligro" icono="undo" disabled={!!problema} ocupado={enviando} onclick={() => (confirmando = true)}>{montoTexto ? `Devolver ${montoTexto}` : 'Devolver'}</Boton>
          </div>
        {/if}
      </section>
    {/if}
  {/if}
</div>

{#if confirmando}
  <Confirmar titulo="Devolver a la tarjeta" accion="Devolver {montoTexto}" variante="peligro" ocupado={enviando} onaceptar={devolver} oncerrar={() => (confirmando = false)}>
    <p>
      Se devolverán {montoTexto} a la tarjeta{t?.tarjeta.ultimos4 ? ` terminada en ${t.tarjeta.ultimos4}` : ''}.
      {esTotal ? 'Si el lote del día no ha cerrado se anula el cobro, y si ya cerró se reembolsa.' : 'Es una parte del cobro, así que va como reembolso.'}
      No se puede deshacer.
    </p>
  </Confirmar>
{/if}

{#if porMarcar}
  <Confirmar titulo="Marcar como «no salió»" accion="Marcar como no salió" ocupado={enviando} onaceptar={noSalio} oncerrar={() => (porMarcar = null)}>
    <p>La devolución de {porMarcar.monto.texto} quedará rechazada y ese monto se podrá volver a devolver. Antes se consulta la pasarela: si la muestra, queda aprobada.</p>
  </Confirmar>
{/if}
