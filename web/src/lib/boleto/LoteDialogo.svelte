<script lang="ts">
  /**
   * Cancelar, revertir, chequear o mandar por correo varios boletos: la cola,
   * uno tras otro. Cada uno queda hecho o con su error, «Detener» corta antes
   * del siguiente y lo que falló se puede reintentar. Por correo va uno por
   * venta. `onlisto` avisa cada vez que algo se hizo, para refrescar la lista.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { type AccionLote, type ItemLote, itemsDeLote, resumenLote } from '#lib/dominio/boleto/lote.ts'
  import type { BoletoFila } from '#lib/dominio/boleto/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { cancelarBoleto, chequearBoletos, enviarBoletoPorCorreo, revertirBoleto } from './api.ts'

  let { accion, boletos, onlisto, oncerrar }: { accion: AccionLote; boletos: BoletoFila[]; onlisto: () => void; oncerrar: () => void } = $props()

  const TITULOS: Record<AccionLote, string> = { cancelar: 'Los pasajeros no viajan', revertir: 'Los pasajeros sí viajan', chequear: 'Los pasajeros se presentaron', correo: 'Enviar boletos por correo' }
  const AVISOS: Record<AccionLote, string> = {
    cancelar: 'Cada asiento queda libre para venderse otra vez. Las ventas, sus facturas y sus importes se conservan: no es una anulación y no se devuelve dinero.',
    revertir: 'Cada boleto vuelve a emitido si su asiento sigue libre.',
    chequear: 'Quedan chequeados, o en tránsito si su salida ya inició.',
    correo: 'Va un correo por venta, con el PDF de todos sus boletos y los datos de la factura.',
  }
  const VERBOS: Record<AccionLote, [string, string]> = { cancelar: ['Cancelar', 'boleto'], revertir: ['Revertir', 'boleto'], chequear: ['Chequear', 'boleto'], correo: ['Enviar', 'correo'] }
  const FALLOS: Record<AccionLote, string> = { cancelar: 'No se pudo cancelar.', revertir: 'No se pudo revertir.', chequear: 'No se pudo chequear.', correo: 'No se pudo enviar.' }

  type Estado = 'pendiente' | 'procesando' | 'hecho' | 'error'
  // La cola se arma una vez, al abrir: lo que se marque después en la lista no entra aquí.
  const inicial = () => itemsDeLote(accion, boletos)
  let items = $state<ItemLote[]>(inicial())
  let estados = $state<Record<string, { estado: Estado; error?: string }>>({})
  let motivo = $state('')
  let procesando = $state(false)
  let detener = $state(false)
  let resumen = $state('')
  let fallidos = $state(0)

  const porHacer = $derived(items.filter((it) => estados[it.clave]?.estado !== 'hecho' && (accion !== 'correo' || it.correo.trim() !== '')))
  const botonProcesar = $derived.by(() => {
    const [verbo, cosa] = VERBOS[accion]
    const n = porHacer.length
    const reintento = porHacer.some((it) => estados[it.clave]?.estado === 'error')
    return `${reintento ? 'Reintentar' : verbo} ${n} ${n === 1 ? cosa : `${cosa}s`}`
  })

  function operar(it: ItemLote): Promise<unknown> {
    const b = it.boletos[0]!
    switch (accion) {
      case 'cancelar':
        return cancelarBoleto(b.id, motivo.trim())
      case 'revertir':
        return revertirBoleto(b.id)
      case 'chequear':
        return chequearBoletos(b.salidaId, { si: [b.id], no: [] })
      case 'correo':
        return enviarBoletoPorCorreo(b.id, it.correo.trim())
    }
  }

  async function procesar() {
    procesando = true
    detener = false
    let alguno = false
    for (const it of [...porHacer]) {
      if (detener) break
      estados[it.clave] = { estado: 'procesando' }
      try {
        await operar(it)
        estados[it.clave] = { estado: 'hecho' }
        alguno = true
      } catch (e) {
        estados[it.clave] = { estado: 'error', error: textoDeError(e) || FALLOS[accion] }
      }
    }
    procesando = false
    const hechos = items.filter((it) => estados[it.clave]?.estado === 'hecho').length
    fallidos = items.filter((it) => estados[it.clave]?.estado === 'error').length
    resumen = resumenLote(accion, hechos, fallidos)
    if (alguno) onlisto()
  }
  const cerrar = () => !procesando && oncerrar()
</script>

<Dialogo titulo={TITULOS[accion]} descripcion={AVISOS[accion]} ancho="md" cerrable={!procesando} bind:abierto={() => true, (x) => !x && cerrar()}>
  <div class="flex flex-col gap-4">
    <ol class="flex max-h-[45dvh] flex-col gap-1.5 overflow-y-auto" aria-label="Boletos en cola">
      {#each items as it (it.clave)}
        {@const e = estados[it.clave]?.estado ?? 'pendiente'}
        <li class="rounded-md border px-3 py-2 {e === 'hecho' ? 'border-jade/50 bg-jade-suave/40' : e === 'error' ? 'border-rojo/50' : 'border-linea'}">
          <div class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <div class="font-medium">{it.titulo}</div>
              <div class="truncate text-sm text-tinta-3">{it.detalle}</div>
            </div>
            {#if e === 'procesando'}<span class="mt-0.5 size-4 shrink-0 animate-spin rounded-full border-2 border-linea-2 border-t-jade" role="status" aria-label="Procesando"></span>
            {:else if e === 'hecho'}<span class="text-jade" title="Hecho"><Icono nombre="check-circle" /></span>
            {:else if e === 'error'}<span class="text-rojo" title="No se pudo"><Icono nombre="error" /></span>{/if}
          </div>
          {#if accion === 'correo'}
            <input class="{control} mt-1.5 h-8 text-sm" type="email" inputmode="email" autocomplete="email" placeholder="Sin correo no se envía" bind:value={it.correo} disabled={procesando || e === 'hecho'} aria-label="Correo de la {it.titulo.toLowerCase()}" />
          {/if}
          {#if estados[it.clave]?.error}<div class="mt-1 text-sm text-rojo">{estados[it.clave]!.error}</div>{/if}
        </li>
      {/each}
    </ol>
    {#if accion === 'cancelar'}
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Motivo, si lo hay (el mismo para todos)</span>
        <textarea class="{control} h-auto py-2" rows="2" maxlength="200" bind:value={motivo} placeholder="P. ej. avisaron que no viajan" disabled={procesando}></textarea>
      </label>
    {/if}
    {#if resumen}<p class="rounded-md p-3 text-sm {fallidos ? 'bg-ambar-suave text-ambar' : 'bg-jade-suave text-jade'}">{resumen}</p>{/if}
  </div>
  {#snippet pie()}
    {#if procesando}
      <Boton variante="quieto" disabled={detener} onclick={() => (detener = true)}>Detener</Boton>
    {:else}
      <Boton variante="quieto" onclick={cerrar}>{resumen ? 'Cerrar' : 'Volver'}</Boton>
    {/if}
    {#if porHacer.length}
      <Boton variante={accion === 'cancelar' ? 'peligro' : 'principal'} ocupado={procesando} onclick={procesar}>{botonProcesar}</Boton>
    {/if}
  {/snippet}
</Dialogo>
