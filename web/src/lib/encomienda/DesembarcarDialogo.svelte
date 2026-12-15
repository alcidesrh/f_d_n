<script lang="ts">
  /**
   * Bajar del bus una encomienda: queda en la bodega de la estación de quien
   * opera (o, desde oficina, la que elija; debe ser una parada de su salida).
   * En su destino queda lista para entregar; en otra, para transbordo.
   */
  import { untrack } from 'svelte'
  import type { EstacionOpcion, FilaEncomienda } from '#lib/dominio/encomienda/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import { errorVenta } from '#lib/venta/api.ts'
  import { desembarcarEncomiendas } from './api.ts'

  let { encomienda: e, estacionUsuario, estaciones, onlisto, oncerrar }: {
    encomienda: FilaEncomienda
    estacionUsuario: EstacionOpcion | null
    estaciones: EstacionOpcion[]
    onlisto: () => void
    oncerrar: () => void
  } = $props()

  /** Al abrir: la estación de quien opera o, desde oficina, su destino. */
  let estacion = $state<number | null>(untrack(() => estacionUsuario?.id ?? e.destino.id))
  let enviando = $state(false)
  let error = $state('')

  async function desembarcar() {
    if (!estacion) return
    enviando = true
    error = ''
    try {
      const r = await desembarcarEncomiendas([e.id], estacionUsuario ? null : estacion)
      if (r.fallidas.length) {
        error = r.fallidas[0]?.error ?? 'No se pudo desembarcar.'
        return
      }
      avisos.exito(`Encomienda ${e.codigo} desembarcada.`)
      onlisto()
      oncerrar()
    } catch (x) {
      error = errorVenta(x)?.error ?? 'No se pudo desembarcar.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Desembarcar {e.codigo}" ancho="md" bind:abierto={() => true, (v) => !v && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p>{e.origen.nombre} → {e.destino.nombre}{e.salida ? `, en la salida ${e.salida.id}` : ''}.</p>
    {#if estacionUsuario}
      <p>Queda en la bodega de <b>{estacionUsuario.nombre}</b>.</p>
    {:else}
      <label class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Estación donde se baja</span>
        <EstacionSelect valor={estacion} {estaciones} vacio="Elegir la estación" oncambio={(id) => (estacion = id)} />
      </label>
    {/if}
    {#if estacion && estacion !== e.destino.id}<p class="rounded-md bg-ambar-suave p-3 text-sm">No es su destino: queda en bodega para subirla a otra salida.</p>{/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" ocupado={enviando} disabled={!estacion} onclick={desembarcar}>Desembarcar</Boton>
  {/snippet}
</Dialogo>
