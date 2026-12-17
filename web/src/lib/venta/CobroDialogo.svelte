<script lang="ts">
  /**
   * Cobro: resumen, forma y moneda de pago, factura por correo. El cobro con
   * tarjeta se hace en el POS; aquí solo se registra la forma de pago. Con
   * asientos de varias salidas, una venta (y una factura) por cada una.
   */
  import { untrack } from 'svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { seleccion } from '#lib/ui/estilos.ts'
  import { fechaCorta, venta, type OpcionesCobro } from './estado.svelte.ts'

  let { cortesia, oncerrar, onconfirmar }: { cortesia: boolean; oncerrar: () => void; onconfirmar: (o: OpcionesCobro) => void } = $props()

  const v = venta()
  const ctx = $derived(v.contexto)
  const correo = $derived(v.cliente?.email ?? null)
  const facturaElectronica = $derived(ctx?.canal === 'estacion')

  let tipoPago = $state<number | null>(null)
  let moneda = $state<number | null>(null)
  let enviarCorreo = $state(false)
  let porSeparado = $state(false)

  $effect.pre(() => untrack(() => {
    const c = v.contexto
    tipoPago = c?.tiposPago.find((t) => /efectivo/i.test(t.nombre))?.id ?? c?.tiposPago[0]?.id ?? null
    moneda = c?.monedas.find((m) => m.sigla === 'GTQ')?.id ?? c?.monedas[0]?.id ?? null
    enviarCorreo = !!v.cliente?.email
    void v.recotizar(cortesia)
    // Al cerrar una cortesía sin emitirla, los precios vuelven a los de la tarifa.
    return () => {
      if (cortesia && !v.vendiendo) void v.recotizar()
    }
  }))

  const ventas = $derived(
    v.grupos.map((g) => ({
      clave: g.clave,
      ruta: g.ruta,
      fecha: fechaCorta(g.fecha),
      numeros: g.asientos.map((a) => g.numeros[a] ?? a).sort((a, b) => a - b),
      total: g.cotizacion?.total.texto ?? '…',
    })),
  )

  function confirmar(e: SubmitEvent) {
    e.preventDefault()
    if (!v.puedeVender) return
    onconfirmar({
      tipoPago: cortesia ? null : tipoPago,
      moneda: cortesia ? null : moneda,
      enviarCorreo: !cortesia && facturaElectronica && enviarCorreo && !!correo,
      cortesia,
      imprimirPorSeparado: v.totalAsientos > 1 && porSeparado,
    })
  }
</script>

<Dialogo titulo={cortesia ? 'Emitir cortesía' : 'Cobrar'} ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <form id="form-cobro" onsubmit={confirmar} class="flex flex-col gap-5">
    <div class="flex flex-col gap-3">
      <div class="flex items-baseline justify-between gap-3 border-b border-linea pb-2">
        <span class="text-tinta-2">Cliente</span>
        <span class="text-right font-medium">{v.cliente?.label}</span>
      </div>
      {#each ventas as g (g.clave)}
        <div class="flex items-start justify-between gap-3">
          <div class="min-w-0">
            <div class="font-medium">{g.ruta}</div>
            <div class="text-sm text-tinta-2">{g.fecha}</div>
          </div>
          <div class="text-right">
            <div class="flex flex-wrap justify-end gap-1">
              {#each g.numeros as n (n)}<span class="letrero inline-grid h-7 min-w-7 place-items-center rounded bg-jade px-1 text-base font-bold text-sobre-jade">{n}</span>{/each}
            </div>
            {#if v.variasSalidas}<div class="mt-1 text-sm tabular-nums text-tinta-2">{g.total}</div>{/if}
          </div>
        </div>
      {/each}
      {#if v.variasSalidas}
        <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">
          {cortesia ? `Se emiten ${ventas.length} cortesías` : `Se registran ${ventas.length} ventas`}, una por salida{!cortesia && facturaElectronica ? ', cada una con su factura' : ''}, y se imprime un ticket por cada una.
        </p>
      {/if}
    </div>

    {#if !cortesia}
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 text-sm font-medium text-tinta-2">Forma de pago</legend>
        <div class="flex flex-wrap gap-2">
          {#each ctx?.tiposPago ?? [] as t (t.id)}
            <label class="cursor-pointer rounded-md border px-3 py-2 text-sm transition-colors has-checked:border-jade has-checked:bg-jade-suave has-checked:font-semibold {tipoPago === t.id ? '' : 'border-linea-2 hover:bg-realce'}">
              <input type="radio" class="sr-only" name="tipoPago" value={t.id} bind:group={tipoPago} />{t.nombre}
            </label>
          {/each}
        </div>
      </fieldset>
      {#if (ctx?.monedas.length ?? 0) > 1}
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Moneda</span>
          <select class={seleccion} bind:value={moneda}>
            {#each ctx?.monedas ?? [] as m (m.id)}<option value={m.id}>{m.sigla}, {m.nombre}</option>{/each}
          </select>
        </label>
      {/if}
      {#if facturaElectronica}
        <label class="flex items-center gap-2 text-sm {correo ? 'cursor-pointer' : 'cursor-not-allowed text-tinta-3'}">
          <input type="checkbox" class="size-4 accent-jade" bind:checked={enviarCorreo} disabled={!correo} />
          {correo ? `Enviar la factura a ${correo}` : 'El cliente no tiene correo para enviarle la factura'}
        </label>
      {/if}
    {:else}
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Los asientos se emiten sin cobro y sin factura.</p>
    {/if}

    {#if v.totalAsientos > 1}
      <label class="flex cursor-pointer items-center gap-2 text-sm">
        <input type="checkbox" class="size-4 accent-jade" bind:checked={porSeparado} />
        Imprimir un ticket por asiento
      </label>
    {/if}

    <div class="flex items-baseline justify-between border-t-2 border-tinta pt-3">
      <span class="text-tinta-2">Total</span>
      <span class="letrero text-4xl font-bold tabular-nums">{v.total?.texto ?? '—'}</span>
    </div>
    {#if v.errorCotizacion}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{v.errorCotizacion}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" type="submit" form="form-cobro" ocupado={v.vendiendo} disabled={!v.puedeVender}>{cortesia ? 'Emitir cortesía' : `Cobrar ${v.total?.texto ?? ''}`}</Boton>
  {/snippet}
</Dialogo>
