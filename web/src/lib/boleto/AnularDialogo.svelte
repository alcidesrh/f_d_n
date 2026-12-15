<script lang="ts">
  /**
   * Anular boletos antes de la hora de salida: el asiento queda libre, la
   * factura se anula en la SAT y, en agencias, el precio vuelve al saldo. Una
   * factura conjunta se anula entera: se ofrece sumar sus demás boletos y,
   * si quedan algunos, se certifica otra solo con ellos. Lo que una regla
   * impide pero admite autorización se intenta igual (ADR-040).
   */
  import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
  import { bloqueoAutorizable } from '#lib/autorizacion/reglas.ts'
  import { facturasEnAnulacion } from '#lib/dominio/venta/anulacion.ts'
  import { motivoNoOperable } from '#lib/dominio/venta/reasignacion.ts'
  import type { BoletoOperable, ResultadoAnulacion } from '#lib/dominio/venta/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { anularBoletos, errorVenta, fetchBoletos } from '#lib/venta/api.ts'

  let { ids, onlisto, oncerrar }: { ids: number[]; onlisto?: (r: ResultadoAnulacion) => void; oncerrar: () => void } = $props()

  let boletos = $state.raw<BoletoOperable[]>([])
  let companeros = $state.raw<BoletoOperable[]>([])
  let extra = $state<number[]>([])
  let cargando = $state(true)
  let errorCarga = $state('')
  let motivo = $state('')
  let enviando = $state(false)
  let error = $state('')
  let bloqueoAuth = $state.raw<unknown>(null)
  let resultado = $state.raw<ResultadoAnulacion | null>(null)

  const todos = $derived([...new Set([...ids, ...extra])])
  const facturas = $derived(facturasEnAnulacion(boletos, todos))
  const bloqueo = $derived(motivoNoOperable(boletos))
  const deAgencia = $derived(boletos.some((b) => b.venta.canal === 'agencia'))
  const agregable = (b: BoletoOperable) => b.operable || !!b.conAutorizacion
  const companerosDe = (xs: number[]) => companeros.filter((c) => xs.includes(c.id))
  const puedeAnular = $derived(!cargando && boletos.length > 0 && !bloqueo && motivo.trim().length > 0 && !enviando)

  $effect(() => {
    void cargar([...ids])
  })

  async function cargar(lista: number[]) {
    cargando = true
    try {
      boletos = await fetchBoletos(lista)
      const otros = [...new Set(facturasEnAnulacion(boletos, lista).flatMap((f) => f.quedan))]
      companeros = otros.length ? await fetchBoletos(otros).catch(() => []) : []
    } catch (e) {
      errorCarga = errorVenta(e)?.error ?? 'No se pudieron cargar los boletos.'
    } finally {
      cargando = false
    }
  }

  function agregar(xs: number[]) {
    const nuevos = companeros.filter((c) => xs.includes(c.id) && !todos.includes(c.id))
    extra = [...extra, ...nuevos.map((c) => c.id)]
    boletos = [...boletos, ...nuevos]
    error = ''
  }

  async function anular() {
    enviando = true
    error = ''
    bloqueoAuth = null
    try {
      const r = await anularBoletos(todos, motivo.trim())
      resultado = r
      if (r.anulados.length) {
        onlisto?.(r)
        if (!r.fallidos.length && !r.refacturadas?.some((x) => x.error)) {
          const nuevas = r.refacturadas?.length ? (r.refacturadas.length === 1 ? ', con factura nueva para los que quedan' : `, con ${r.refacturadas.length} facturas nuevas`) : ''
          avisos.exito(`${r.anulados.length === 1 ? 'Boleto anulado' : `${r.anulados.length} boletos anulados`}${nuevas}.`)
          oncerrar()
        }
      }
    } catch (e) {
      error = errorVenta(e)?.error ?? 'No se pudo anular.'
      bloqueoAuth = bloqueoAutorizable(e) ? e : null
    } finally {
      enviando = false
    }
  }

  function textoRefactura(r: NonNullable<ResultadoAnulacion['refacturadas']>[number]) {
    if (r.error) return `Venta ${r.venta}: la factura de los boletos que quedan no se certificó (${r.error}). Quedó pendiente y se reintenta sola.`
    return `Venta ${r.venta}: se emitió la factura ${[r.factura?.serie, r.factura?.numero].filter((x) => x != null).join('-')} con los boletos que quedan.`
  }

  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))
</script>

<Dialogo titulo={boletos.length === 1 || ids.length === 1 ? 'Anular boleto' : 'Anular boletos'} ancho="md" bind:abierto={() => true, (v) => !v && oncerrar()}>
  {#if cargando}
    <div class="h-28 animate-pulse rounded-md bg-realce"></div>
  {:else if errorCarga}
    <p class="rounded-md bg-rojo-suave p-3 text-rojo">{errorCarga}</p>
  {:else}
    <div class="flex flex-col gap-4">
      <ul class="flex flex-col divide-y divide-linea rounded-md border border-linea">
        {#each boletos as b (b.id)}
          <li class="flex flex-col gap-0.5 px-3 py-2 {!b.operable && !b.conAutorizacion ? 'bg-rojo-suave/40' : ''}">
            <div class="flex items-baseline justify-between gap-3">
              <span><span class="letrero text-lg font-bold">{b.asiento.numero}</span> <span class="text-tinta-2">{b.pasajero ?? 'Sin pasajero'}</span></span>
              <span class="font-medium">{b.precio?.texto ?? '—'}</span>
            </div>
            <div class="text-sm text-tinta-3">{b.trayecto.origen} → {b.trayecto.destino}, {fechaHora(b.salida.fecha)}, venta {b.venta.id}</div>
            {#if !b.operable && b.conAutorizacion}
              <div class="text-sm text-ambar">{b.motivo} Se puede con una autorización.</div>
            {:else if !b.operable}
              <div class="text-sm text-rojo">{b.motivo}</div>
            {/if}
          </li>
        {/each}
      </ul>

      {#if bloqueo}<p class="rounded-md bg-ambar-suave p-3 text-sm">{bloqueo}. Quítalo de la selección para continuar.</p>{/if}

      {#each facturas as f (f.venta)}
        <div class="rounded-md bg-ambar-suave p-3 text-sm">
          {#if f.cubre > 1}
            <p class="font-semibold">La factura {f.factura ?? ''} de la venta {f.venta} cubre {f.cubre} boletos</p>
            <p>Se anula en la SAT{f.quedan.length ? ` y se emite otra con ${f.quedan.length === 1 ? 'el boleto que queda' : `los ${f.quedan.length} que quedan`}` : ''}.</p>
            {#if f.quedan.length}
              <ul class="mt-2 flex flex-col gap-1">
                {#each companerosDe(f.quedan) as c (c.id)}
                  <li class="flex items-center justify-between gap-2">
                    <span class="min-w-0 truncate">Asiento {c.asiento.numero}, {c.pasajero ?? 'sin pasajero'}, {c.precio?.texto ?? '—'}</span>
                    <Boton tam="sm" icono="add" disabled={!agregable(c) || enviando || !!resultado} title={agregable(c) ? 'Anularlo también' : (c.motivo ?? '')} onclick={() => agregar([c.id])}>Agregar</Boton>
                  </li>
                {/each}
                {#if companerosDe(f.quedan).length < f.quedan.length}
                  <li class="text-tinta-2">{f.quedan.length - companerosDe(f.quedan).length} boleto(s) que no puedes ver.</li>
                {/if}
              </ul>
            {/if}
          {:else}
            La factura {f.factura ?? ''} de la venta {f.venta} se anula en la SAT.
          {/if}
        </div>
      {/each}
      {#if deAgencia}<p class="text-sm text-tinta-2">El precio vuelve al saldo de la agencia.</p>{/if}

      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Motivo</span>
        <textarea class="{control} h-auto py-2" rows="2" maxlength="200" bind:value={motivo} placeholder="P. ej. el pasajero desistió del viaje" disabled={enviando || !!resultado}></textarea>
      </label>

      {#if error}
        <div class="flex flex-wrap items-center gap-3 rounded-md p-3 text-sm {bloqueoAuth ? 'bg-ambar-suave' : 'bg-rojo-suave text-rojo'}">
          <span class="flex-1">{error}</span>
          {#if bloqueoAuth}
            <Boton tam="sm" icono="verified-user-outline" onclick={() => (autorizaciones.ofrecer(bloqueoAuth), oncerrar())}>Pedir autorización</Boton>
          {/if}
        </div>
      {/if}
      {#if resultado}
        {#if resultado.anulados.length}<p class="rounded-md bg-jade-suave p-3 text-sm">{resultado.anulados.length === 1 ? 'Se anuló 1 boleto.' : `Se anularon ${resultado.anulados.length} boletos.`}</p>{/if}
        {#each resultado.fallidos as f (f.venta)}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">Venta {f.venta}: {f.error}</p>{/each}
        {#each resultado.refacturadas ?? [] as r (r.venta)}<p class="rounded-md p-3 text-sm {r.error ? 'bg-ambar-suave' : 'bg-jade-suave'}">{textoRefactura(r)}</p>{/each}
      {/if}
    </div>
  {/if}
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>{resultado ? 'Cerrar' : 'Cancelar'}</Boton>
    {#if !resultado}
      <Boton variante="peligro" ocupado={enviando} disabled={!puedeAnular} onclick={anular}>{todos.length === 1 ? 'Anular boleto' : `Anular ${todos.length} boletos`}</Boton>
    {/if}
  {/snippet}
</Dialogo>
