<script lang="ts">
  /**
   * Cambiar la ruta por la que viajará una encomienda que espera en bodega:
   * las rutas que pasan por donde está y luego por su destino. La empresa no
   * cambia, así que se avisa cuando la suya no tiene salidas en esa ruta.
   */
  import type { FilaEncomienda, RutaOpcion } from '#lib/dominio/encomienda/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { errorVenta } from '#lib/venta/api.ts'
  import { cambiarRutaEncomienda, fetchRutasEncomienda } from './api.ts'

  let { encomienda: e, desde, onlisto, oncerrar }: { encomienda: FilaEncomienda; desde: number; onlisto: () => void; oncerrar: () => void } = $props()

  let rutas = $state.raw<RutaOpcion[]>([])
  let ruta = $state<number | null>(null)
  let cargando = $state(true)
  let guardando = $state(false)

  const empresa = $derived(e.empresa.alias ?? e.empresa.nombre)
  const operaSuEmpresa = (r: RutaOpcion) => r.empresas.some((x) => x.id === e.empresa.id)

  $effect(() => {
    ruta = e.ruta?.id ?? null
    fetchRutasEncomienda(desde, e.destino.id).then(
      (r) => ((rutas = r), (cargando = false)),
      () => (avisos.error('No se pudieron cargar las rutas.'), oncerrar()),
    )
  })

  async function guardar() {
    if (!ruta) return
    guardando = true
    try {
      await cambiarRutaEncomienda(e.id, ruta)
      avisos.exito(`Ruta de ${e.codigo} cambiada.`)
      onlisto()
      oncerrar()
    } catch (x) {
      avisos.error(errorVenta(x)?.error ?? 'No se pudo cambiar la ruta.')
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo="Cambiar la ruta de {e.codigo}" ancho="md" bind:abierto={() => true, (v) => !v && !guardando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p class="text-sm">De {e.ubicacion?.nombre ?? 'esta bodega'} a {e.destino.nombre}. Viaja solo en salidas de {e.empresa.nombre}.</p>
    {#if cargando}
      <div class="h-28 animate-pulse rounded-md bg-realce"></div>
    {:else if !rutas.length}
      <p class="rounded-md border border-dashed border-linea-2 py-8 text-center text-sm text-tinta-2">Ninguna ruta pasa por aquí y luego por su destino.</p>
    {:else}
      <div class="flex max-h-80 flex-col gap-1.5 overflow-y-auto" role="radiogroup" aria-label="Rutas">
        {#each rutas as r (r.id)}
          {@const on = ruta === r.id}
          <button type="button" role="radio" aria-checked={on} class="flex flex-col rounded-md border px-3 py-2.5 text-left {on ? 'border-jade bg-jade-suave' : 'border-linea hover:bg-realce'}" onclick={() => (ruta = r.id)}>
            <span class="font-medium">{r.nombre}{#if r.id === e.ruta?.id}<span class="font-normal text-tinta-3">, la actual</span>{/if}</span>
            <span class="text-xs {operaSuEmpresa(r) ? 'text-tinta-3' : 'text-ambar'}">{operaSuEmpresa(r) ? `${empresa} tiene salidas en esta ruta esta semana` : `${empresa} no tiene salidas en esta ruta esta semana`}</span>
          </button>
        {/each}
      </div>
    {/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={guardando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" ocupado={guardando} disabled={!ruta || ruta === e.ruta?.id} onclick={guardar}>Cambiar la ruta</Boton>
  {/snippet}
</Dialogo>
