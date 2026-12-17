<script lang="ts">
  /** La salida de una operación de consola. Mientras está en cola o corriendo se vuelve a pedir cada 2 s y baja sola al final. */
  import { onDestroy, tick, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { describirParametros, ESTADO, viva, type Operacion } from '#lib/dominio/consola/comandos.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { cancelarOperacion, fetchOperacion } from './api.ts'

  let { id, puedeCancelar = false, oncambio, oncerrar }: { id: number; puedeCancelar?: boolean; oncambio: (o: Operacion) => void; oncerrar: () => void } = $props()

  let operacion = $state.raw<Operacion | null>(null)
  let caja = $state<HTMLPreElement | null>(null)
  let temporizador: ReturnType<typeof setTimeout> | undefined
  let cerrado = false

  async function cargar() {
    try {
      const anterior = operacion?.estado
      operacion = await fetchOperacion(id)
      if (cerrado) return
      if (anterior && anterior !== operacion.estado) oncambio(operacion)
      await tick()
      caja?.scrollTo({ top: caja.scrollHeight })
      if (viva(operacion)) temporizador = setTimeout(() => void cargar(), 2000)
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }
  untrack(() => void cargar())
  onDestroy(() => {
    cerrado = true
    clearTimeout(temporizador)
  })

  async function cancelar() {
    if (!operacion) return
    try {
      operacion = { ...operacion, ...(await cancelarOperacion(operacion.id)) }
      oncambio(operacion)
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }

  async function copiar() {
    try {
      await navigator.clipboard.writeText(operacion?.salida ?? '')
      avisos.exito('Salida copiada')
    } catch {
      avisos.aviso('El navegador no dejó copiar: selecciónala a mano.')
    }
  }
</script>

<Dialogo titulo={operacion?.titulo ?? 'Operación'} ancho="xl" bind:abierto={() => true, (v) => !v && oncerrar()}>
  {#if operacion}
    <div class="flex flex-col gap-3">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
        <Pastilla etiqueta={ESTADO[operacion.estado].etiqueta} severidad={ESTADO[operacion.estado].severidad} />
        <code class="text-xs">{operacion.comando}</code>
        {#if describirParametros(operacion.parametros)}<span class="text-xs text-tinta-3">{describirParametros(operacion.parametros)}</span>{/if}
        <span class="ml-auto text-xs text-tinta-3">{operacion.solicitadoPor ?? 'Sin usuario'}, {fechaCorta(operacion.solicitadoEn)}{operacion.codigoSalida !== null ? `, código ${operacion.codigoSalida}` : ''}</span>
      </div>
      <pre bind:this={caja} class="max-h-[60vh] min-h-32 overflow-auto rounded-md bg-asfalto p-3 font-mono text-xs leading-relaxed break-words whitespace-pre-wrap text-anden">{operacion.salida || (viva(operacion) ? 'Esperando la salida…' : '(sin salida)')}</pre>
    </div>
  {:else}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {/if}
  {#snippet pie()}
    {#if operacion?.estado === 'en_cola' && puedeCancelar}<Boton variante="peligro" onclick={cancelar}>Cancelar operación</Boton>{/if}
    <Boton variante="quieto" icono="content-copy-outline" disabled={!operacion?.salida} onclick={copiar}>Copiar salida</Boton>
    <Boton onclick={oncerrar}>Cerrar</Boton>
  {/snippet}
</Dialogo>
