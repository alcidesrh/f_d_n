<script lang="ts">
  /**
   * Registrar un depósito de agencia: agencia, fecha en el banco, número de
   * boleta, importe, si aplica bono y una observación. El saldo no cambia
   * hasta que se acredita. Un usuario de agencia la tiene fija y no decide el
   * bono. Lo usan la página de registrar y el diálogo del listado.
   */
  import type { Snippet } from 'svelte'
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { aNuevoDeposito, bonoPrevisto, erroresDeposito, MAX_BOLETA, quetzales, type BorradorDeposito } from '#lib/dominio/agencia/depositos.ts'
  import type { DepositoFila, OpcionesDepositos } from '#lib/dominio/agencia/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { registrarDeposito } from './api.ts'

  let { opciones, agenciaInicial = null, onregistrado, acciones }: { opciones: OpcionesDepositos; agenciaInicial?: number | null; onregistrado: (d: DepositoFila) => void; acciones?: Snippet } = $props()

  const nuevo = (): BorradorDeposito => ({
    agencia: opciones.agenciaPropia ?? agenciaInicial ?? null,
    fecha: opciones.hoy,
    importe: null,
    numeroBoleta: '',
    aplicaBono: true,
    observacion: '',
  })

  let b = $state<BorradorDeposito>(untrack(nuevo))
  let enviando = $state(false)
  let intentado = $state(false)
  let error = $state('')

  const agencia = $derived(opciones.agencias.find((a) => a.id === b.agencia) ?? null)
  const moneda = $derived(agencia?.moneda ?? 'GTQ')
  const porcentaje = $derived(Number(agencia?.porcentajeBonificacion ?? 0))
  const bono = $derived(bonoPrevisto(Math.round((b.importe ?? 0) * 100), agencia?.porcentajeBonificacion ?? null, b.aplicaBono))
  const errores = $derived(erroresDeposito(b, opciones.hoy))
  /** Los errores se muestran después del primer intento. */
  const mostrar = $derived(intentado ? errores : {})
  const fijaAgencia = $derived(opciones.agenciaPropia !== null)

  async function enviar(x: SubmitEvent) {
    x.preventDefault()
    intentado = true
    error = ''
    if (Object.keys(errores).length) return
    enviando = true
    try {
      const d = await registrarDeposito(aNuevoDeposito(b))
      onregistrado(d)
      b = nuevo()
      intentado = false
    } catch (e) {
      error = textoDeError(e) || 'No se pudo registrar el depósito.'
    } finally {
      enviando = false
    }
  }
</script>

<form class="@container flex flex-col gap-4" novalidate onsubmit={enviar}>
  <div class="grid grid-cols-1 gap-4 @lg:grid-cols-2">
    <Campo etiqueta="Agencia" para="dep-agencia" error={mostrar.agencia} class="@lg:col-span-2">
      <select id="dep-agencia" class={seleccion} disabled={fijaAgencia || enviando} aria-invalid={!!mostrar.agencia} bind:value={b.agencia}>
        <option value={null}>Elige la agencia</option>
        {#each opciones.agencias as a (a.id)}<option value={a.id}>{a.nombre}{a.activo ? '' : ' (bloqueada)'}</option>{/each}
      </select>
    </Campo>
    <Campo etiqueta="Fecha del depósito" para="dep-fecha" error={mostrar.fecha}>
      <input id="dep-fecha" type="date" class={control} max={opciones.hoy} disabled={enviando} aria-invalid={!!mostrar.fecha} value={b.fecha ?? ''} onchange={(e) => (b.fecha = e.currentTarget.value || null)} />
    </Campo>
    <Campo etiqueta="Número de boleta" para="dep-boleta" error={mostrar.numeroBoleta}>
      <input id="dep-boleta" class={control} maxlength={MAX_BOLETA} autocomplete="off" disabled={enviando} aria-invalid={!!mostrar.numeroBoleta} bind:value={b.numeroBoleta} />
    </Campo>
    <Campo etiqueta="Importe" para="dep-importe" error={mostrar.importe} class="@lg:col-span-2">
      <span class="relative">
        <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3">{moneda === 'GTQ' ? 'Q' : moneda}</span>
        <input id="dep-importe" type="number" inputmode="decimal" min="0" step="0.01" class="{control} letrero h-12 pl-10 text-xl font-bold tabular-nums" disabled={enviando} aria-invalid={!!mostrar.importe} bind:value={b.importe} />
      </span>
    </Campo>
  </div>

  <div class="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-md bg-realce px-3 py-2.5 text-sm">
    <label class="flex items-center gap-2 {opciones.puede.elegirBono ? 'cursor-pointer' : 'opacity-70'}">
      <input type="checkbox" class="size-4 accent-jade" disabled={!opciones.puede.elegirBono || enviando} bind:checked={b.aplicaBono} />
      Aplica bono
    </label>
    {#if agencia}
      <span class="text-tinta-2">
        {#if porcentaje > 0}
          {agencia.porcentajeBonificacion} % de bonificación{#if b.aplicaBono && bono > 0}: <b class="font-semibold text-jade tabular-nums">{quetzales(bono, moneda)}</b> al acreditarse{/if}
        {:else}
          La agencia no tiene bonificación.
        {/if}
      </span>
    {/if}
  </div>

  <Campo etiqueta="Observación (opcional)" para="dep-observacion">
    <textarea id="dep-observacion" class="{control} h-auto min-h-20 py-2" rows="2" maxlength="200" disabled={enviando} bind:value={b.observacion}></textarea>
  </Campo>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="flex flex-wrap justify-end gap-2">
    {@render acciones?.()}
    <Boton variante="principal" type="submit" icono="savings-outline" ocupado={enviando}>Registrar el depósito</Boton>
  </div>
</form>
