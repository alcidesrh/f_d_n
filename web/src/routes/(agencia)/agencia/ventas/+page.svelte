<script lang="ts">
  /**
   * Las ventas de la agencia en un día, las últimas primero, de todos sus
   * usuarios. Se filtran por ruta y usuario; cada una se ve (el boleto) y se
   * envía por correo. `?venta=` resalta una (el enlace del resultado de la venta).
   */
  import { page } from '$app/state'
  import { onMount, untrack } from 'svelte'
  import BoletoDialogo from '#lib/agencia/app/BoletoDialogo.svelte'
  import { enviarBoletoAgencia, fetchVentasAgencia } from '#lib/agencia/app/api.ts'
  import { ventaAgencia } from '#lib/agencia/app/venta.svelte.ts'
  import type { VentaAgenciaFila } from '#lib/dominio/agencia/app-types.ts'
  import { correoValido } from '#lib/dominio/agencia/app-venta.ts'
  import { diaISO, hora } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { errorVenta } from '#lib/venta/api.ts'

  const hoy = diaISO(new Date())
  let dia = $state(hoy)
  let ruta = $state<number | null>(null)
  let usuario = $state<number | null>(null)
  let ventas = $state.raw<VentaAgenciaFila[]>([])
  let usuarios = $state.raw<Array<{ id: number; username: string }>>([])
  let cargando = $state(true)
  let error = $state('')
  const resaltada = Number(page.url.searchParams.get('venta')) || null

  let viendo = $state<number | null>(null)
  let aEnviar = $state<number | null>(null)
  let correo = $state('')
  let mandando = $state(false)

  const vivas = $derived(ventas.filter((v) => !v.anulada))
  const asientos = $derived(vivas.reduce((n, v) => n + v.asientos, 0))

  const fechaHora = (iso: string | null) =>
    iso ? new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso)) : '—'

  let pedido = 0
  async function cargar(filtros: { fecha: string; ruta: number | null; usuario: number | null }) {
    const n = ++pedido
    cargando = true
    error = ''
    try {
      const r = await fetchVentasAgencia(filtros)
      if (n !== pedido) return
      ventas = r.ventas
      usuarios = r.usuarios
    } catch (e) {
      if (n === pedido) error = errorVenta(e)?.error ?? 'No se pudieron cargar las ventas.'
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    const filtros = { fecha: dia, ruta, usuario }
    untrack(() => void cargar(filtros))
  })

  function enviar(id: number) {
    aEnviar = id
    correo = ''
  }

  async function mandar(e: SubmitEvent) {
    e.preventDefault()
    const destino = correo.trim()
    if (!aEnviar || !destino || !correoValido(destino)) return
    mandando = true
    try {
      await enviarBoletoAgencia(aEnviar, destino)
      avisos.exito(`Boleto enviado a ${destino}`)
      aEnviar = null
    } catch (err) {
      avisos.error(errorVenta(err)?.error ?? 'No se pudo enviar el boleto.')
    } finally {
      mandando = false
    }
  }

  onMount(() => {
    if (!ventaAgencia.rutas) void ventaAgencia.cargarRutas().catch(() => undefined)
  })
</script>

<div class="flex flex-col gap-4">
  <div class="grid grid-cols-2 gap-2">
    <label class="col-span-2">
      <span class="sr-only">Ruta</span>
      <select class={seleccion} value={ruta ?? ''} onchange={(e) => (ruta = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
        <option value="">Todas las rutas</option>
        {#each ventaAgencia.opcionesRuta as r (r.id)}<option value={r.id}>{r.nombre}</option>{/each}
      </select>
    </label>
    <label>
      <span class="sr-only">Día</span>
      <input type="date" class={control} max={hoy} value={dia} onchange={(e) => e.currentTarget.value && (dia = e.currentTarget.value)} />
    </label>
    <label>
      <span class="sr-only">Usuario</span>
      <select class={seleccion} value={usuario ?? ''} onchange={(e) => (usuario = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
        <option value="">Todos</option>
        {#each usuarios as u (u.id)}<option value={u.id}>{u.username}</option>{/each}
      </select>
    </label>
  </div>

  {#if ventas.length}
    <p class="text-sm text-tinta-2">
      <span class="font-semibold text-tinta tabular-nums">{vivas.length}</span> {vivas.length === 1 ? 'venta' : 'ventas'}, <span class="font-semibold text-tinta tabular-nums">{asientos}</span> {asientos === 1 ? 'asiento' : 'asientos'}{ventas.length > vivas.length ? ` y ${ventas.length - vivas.length} anuladas` : ''}
    </p>
  {/if}

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if cargando && !ventas.length}
    <div class="flex flex-col gap-2">{#each { length: 3 } as _, i (i)}<div class="h-20 animate-pulse rounded-lg bg-realce"></div>{/each}</div>
  {:else if !ventas.length && !error}
    <div class="flex flex-col items-center gap-2 rounded-lg border border-dashed border-linea-2 py-12 text-tinta-2">
      <Icono nombre="receipt-long-outline" tam={32} class="text-tinta-3" />
      <p class="text-sm">No hay ventas este día.</p>
    </div>
  {:else}
    <ul class="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
      {#each ventas as v (v.id)}
        <li class="flex items-center gap-3 py-3 pr-2 pl-4 {v.id === resaltada ? 'bg-jade-suave/50 shadow-[inset_3px_0_0_var(--color-jade)]' : ''} {v.anulada ? 'opacity-55' : ''}">
          <span class="flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="flex items-baseline gap-2">
              <span class="letrero text-lg font-bold">{v.ruta.siglas}</span>
              <span class="text-sm text-tinta-2">{v.asientos} {v.asientos === 1 ? 'asiento' : 'asientos'}</span>
              {#if v.anulada}<span class="rounded-full bg-realce px-2 py-0.5 text-xs font-semibold text-tinta-2">Anulada</span>{/if}
            </span>
            <span class="text-xs text-tinta-3 first-letter:uppercase">Sale {fechaHora(v.salida)}</span>
            <span class="text-xs text-tinta-3">Vendida a las {hora(v.creada)} por {v.usuario?.username ?? '—'}</span>
          </span>
          <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Ver el boleto" title="Ver el boleto" onclick={() => (viendo = v.id)}><Icono nombre="visibility-outline" /></button>
          <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40" aria-label="Enviar el boleto" title="Enviar el boleto" disabled={v.anulada} onclick={() => enviar(v.id)}><Icono nombre="send-outline" /></button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if viendo}<BoletoDialogo venta={viendo} oncerrar={() => (viendo = null)} />{/if}

{#if aEnviar}
  <Dialogo bind:abierto={() => true, (a) => !a && (aEnviar = null)} titulo="Enviar el boleto" ancho="sm">
    <form id="form-enviar" class="flex flex-col gap-1.5" onsubmit={mandar}>
      <label for="agencia-enviar-correo" class="text-sm font-medium">Correo</label>
      <!-- svelte-ignore a11y_autofocus -->
      <input id="agencia-enviar-correo" class={control} type="email" inputmode="email" autocomplete="email" autofocus aria-invalid={correo !== '' && !correoValido(correo)} bind:value={correo} />
    </form>
    {#snippet pie()}
      <Boton onclick={() => (aEnviar = null)}>Cancelar</Boton>
      <Boton variante="principal" type="submit" form="form-enviar" icono="send" disabled={!correo.trim() || !correoValido(correo)} ocupado={mandando}>Enviar</Boton>
    {/snippet}
  </Dialogo>
{/if}
