<script lang="ts">
  /**
   * Subir a un bus una encomienda que está en bodega: las salidas de su
   * empresa que pasan ese día por la estación donde está (a la hora en esa
   * parada). Primero las que la llevan hasta su destino; las demás la acercan
   * y allí se transborda.
   */
  import type { FilaEncomienda, SalidaEstacion } from '#lib/dominio/encomienda/types.ts'
  import { diaISO, hora } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { errorVenta } from '#lib/venta/api.ts'
  import { embarcarEncomiendas, fetchSalidasEstacion } from './api.ts'

  let { encomienda: e, onlisto, oncerrar }: { encomienda: FilaEncomienda; onlisto: () => void; oncerrar: () => void } = $props()

  let dia = $state(diaISO(new Date()))
  let salidas = $state.raw<SalidaEstacion[]>([])
  let elegida = $state<number | null>(null)
  let cargando = $state(true)
  let enviando = $state(false)
  let error = $state('')

  /** De su empresa, que sigan desde ahí y no estén cerradas; primero las que llegan al destino. */
  const opciones = $derived(
    salidas
      .filter((s) => s.sigue && s.empresa?.id === e.empresa.id && !['finalizada', 'cancelada'].includes(s.estado))
      .sort((a, b) => Number(b.llegaADestino) - Number(a.llegaADestino) || a.hora.localeCompare(b.hora)),
  )

  let pedido = 0
  $effect(() => {
    const d = dia
    const n = ++pedido
    if (!e.ubicacion) return
    cargando = true
    error = ''
    elegida = null
    fetchSalidasEstacion(d, e.ubicacion.id, e.destino.id).then(
      (r) => {
        if (n !== pedido) return
        salidas = r
        elegida = opciones.find((s) => s.llegaADestino && new Date(s.hora).getTime() > Date.now())?.id ?? null
        cargando = false
      },
      (x) => {
        if (n !== pedido) return
        error = errorVenta(x)?.error ?? 'No se pudieron cargar las salidas.'
        cargando = false
      },
    )
  })

  function mover(dias: number) {
    const d = new Date(`${dia}T12:00:00`)
    d.setDate(d.getDate() + dias)
    dia = diaISO(d)
  }

  async function embarcar() {
    if (!elegida) return
    enviando = true
    error = ''
    try {
      const r = await embarcarEncomiendas([e.id], elegida)
      if (r.fallidas.length) {
        error = r.fallidas[0]?.error ?? 'No se pudo embarcar.'
        return
      }
      avisos.exito(`Encomienda ${e.codigo} embarcada.`)
      onlisto()
      oncerrar()
    } catch (x) {
      error = errorVenta(x)?.error ?? 'No se pudo embarcar.'
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Embarcar {e.codigo}" ancho="md" bind:abierto={() => true, (v) => !v && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p>En la bodega de {e.ubicacion?.nombre ?? '—'}, va a {e.destino.nombre}, {e.bultos} {e.bultos === 1 ? 'bulto' : 'bultos'}.</p>
    <div class="flex items-center gap-1">
      <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Día anterior" onclick={() => mover(-1)}><Icono nombre="chevron-left" /></button>
      <input type="date" class="{control} flex-1" aria-label="Día de la salida" value={dia} onchange={(x) => x.currentTarget.value && (dia = x.currentTarget.value)} />
      <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Día siguiente" onclick={() => mover(1)}><Icono nombre="chevron-right" /></button>
    </div>
    {#if cargando}
      <div class="h-32 animate-pulse rounded-md bg-realce"></div>
    {:else if !opciones.length}
      <p class="rounded-md border border-dashed border-linea-2 py-8 text-center text-sm text-tinta-2">Ninguna salida de {e.empresa.alias ?? e.empresa.nombre} sigue desde {e.ubicacion?.nombre ?? 'esa estación'} ese día. Prueba otro día.</p>
    {:else}
      <div class="flex max-h-80 flex-col gap-1.5 overflow-y-auto" role="radiogroup" aria-label="Salidas">
        {#each opciones as s (s.id)}
          {@const on = elegida === s.id}
          <button type="button" role="radio" aria-checked={on} class="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-2.5 text-left {on ? 'border-jade bg-jade-suave' : 'border-linea hover:bg-realce'}" onclick={() => (elegida = s.id)}>
            <span class="letrero text-xl font-bold tabular-nums">{hora(s.hora)}</span>
            <span class="min-w-0"><span class="block truncate">{s.ruta ?? 'Sin ruta'}</span>{#if s.bus}<span class="block text-xs text-tinta-3">Bus {s.bus}</span>{/if}</span>
            <span class="rounded-full px-2.5 py-0.5 text-xs font-semibold {s.llegaADestino ? 'bg-jade-suave text-jade' : 'bg-ambar-suave text-ambar'}">{s.llegaADestino ? 'Llega a destino' : 'Transbordo'}</span>
          </button>
        {/each}
      </div>
    {/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" ocupado={enviando} disabled={!elegida} onclick={embarcar}>Embarcar</Boton>
  {/snippet}
</Dialogo>
