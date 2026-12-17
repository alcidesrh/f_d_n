<script lang="ts">
  /**
   * Acreditar o rechazar un depósito registrado. Acreditar suma el importe y
   * su bono al saldo de la agencia; rechazar pide el motivo y el saldo no
   * cambia. En los dos casos la agencia recibe el aviso por el chat.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { quetzales } from '#lib/dominio/agencia/depositos.ts'
  import type { DepositoFila } from '#lib/dominio/agencia/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { acreditarDeposito, rechazarDeposito } from './api.ts'

  let { accion, deposito: d, onlisto, oncerrar }: { accion: 'acreditar' | 'rechazar'; deposito: DepositoFila; onlisto: (d: DepositoFila) => void; oncerrar: () => void } = $props()

  let motivo = $state('')
  let intentado = $state(false)
  let enviando = $state(false)
  let error = $state('')

  const dia = (iso: string) => iso.split('-').reverse().join('/')
  const bono = $derived(d.aplicaBono ? d.bono.centavos : 0)

  async function confirmar() {
    intentado = true
    error = ''
    if (accion === 'rechazar' && !motivo.trim()) return
    enviando = true
    try {
      const r = accion === 'acreditar' ? await acreditarDeposito(d.id) : await rechazarDeposito(d.id, motivo.trim())
      avisos.exito(accion === 'acreditar' ? `Depósito acreditado a ${r.agencia.nombre}.` : `Depósito con boleta ${r.numeroBoleta} rechazado.`)
      onlisto(r)
      oncerrar()
    } catch (e) {
      error = textoDeError(e) || (accion === 'acreditar' ? 'No se pudo acreditar el depósito.' : 'No se pudo rechazar el depósito.')
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo={accion === 'acreditar' ? 'Acreditar el depósito' : 'Rechazar el depósito'} ancho="sm" bind:abierto={() => true, (v) => !v && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p>{d.agencia.nombre}, boleta {d.numeroBoleta} del {dia(d.fecha)}. Lo registró {d.creadoPor ?? 'alguien sin usuario'}.</p>
    {#if accion === 'acreditar'}
      <dl class="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-1.5 rounded-md bg-asfalto px-4 py-3 text-sobre-asfalto">
        <dt class="text-sm text-sobre-asfalto/70">Depósito</dt><dd class="text-right tabular-nums">{d.importe.texto}</dd>
        <dt class="text-sm text-sobre-asfalto/70">Bono</dt><dd class="text-right tabular-nums">{d.aplicaBono ? d.bono.texto : 'No aplica'}</dd>
        <dt class="self-end border-t border-white/15 pt-2 text-sm">Se suma al saldo</dt>
        <dd class="letrero border-t border-white/15 pt-2 text-right text-2xl font-bold text-jade-asfalto tabular-nums">{quetzales(d.importe.centavos + bono, d.importe.moneda)}</dd>
      </dl>
      {#if d.observacion}<p class="text-sm text-tinta-2">{d.observacion}</p>{/if}
    {:else}
      <Campo etiqueta="Por qué se rechaza" para="dep-motivo" error={intentado && !motivo.trim() ? 'Escribe el motivo; la agencia lo recibe.' : null}>
        <!-- svelte-ignore a11y_autofocus -->
        <textarea id="dep-motivo" class="{control} h-auto min-h-20 py-2" rows="2" maxlength="200" autofocus placeholder="Por ejemplo, la boleta no aparece en el estado de cuenta" disabled={enviando} aria-invalid={intentado && !motivo.trim()} bind:value={motivo}></textarea>
      </Campo>
      <p class="text-sm text-tinta-2">El saldo de la agencia no cambia.</p>
    {/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Volver</Boton>
    {#if accion === 'acreditar'}
      <Boton variante="principal" icono="check-circle-outline" ocupado={enviando} onclick={confirmar}>Acreditar</Boton>
    {:else}
      <Boton variante="peligro" icono="block" ocupado={enviando} onclick={confirmar}>Rechazar</Boton>
    {/if}
  {/snippet}
</Dialogo>
