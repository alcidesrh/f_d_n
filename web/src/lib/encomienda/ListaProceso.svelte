<script lang="ts">
  /**
   * Lista marcable de «procesar por salida»: en bodega resalta lo que esta
   * salida lleva hasta su destino; a bordo, lo que baja aquí. «Todas» arriba
   * marca o desmarca solo las de esta lista.
   */
  import type { FilaProceso } from '#lib/dominio/encomienda/types.ts'

  let { filas, marcadas = $bindable(), modo }: { filas: FilaProceso[]; marcadas: number[]; modo: 'bodega' | 'bordo' } = $props()

  const ids = $derived(filas.map((e) => e.id))
  const todas = $derived(ids.length > 0 && ids.every((id) => marcadas.includes(id)))
  const algunas = $derived(ids.some((id) => marcadas.includes(id)))
  const destacada = (e: FilaProceso) => (modo === 'bordo' ? e.bajaAqui : e.llegaADestino)

  function alternar(id: number) {
    marcadas = marcadas.includes(id) ? marcadas.filter((x) => x !== id) : [...marcadas, id]
  }
  function alternarTodas(si: boolean) {
    const fuera = marcadas.filter((id) => !ids.includes(id))
    marcadas = si ? [...fuera, ...ids] : fuera
  }
</script>

<div class="flex flex-col gap-1">
  <label class="flex items-center gap-2.5 px-3 py-1 text-sm text-tinta-2">
    <input type="checkbox" class="size-4 accent-jade" checked={todas} indeterminate={algunas && !todas} onchange={(e) => alternarTodas(e.currentTarget.checked)} />
    Todas
  </label>
  <ul class="flex flex-col gap-1 @5xl:max-h-[30rem] @5xl:overflow-y-auto">
    {#each filas as e (e.id)}
      {@const on = marcadas.includes(e.id)}
      <li>
        <label class="grid cursor-pointer grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 rounded-md border px-3 py-2 transition-colors {on ? 'border-jade bg-jade-suave' : destacada(e) ? 'border-linea-2 bg-papel hover:bg-realce' : 'border-transparent hover:bg-realce'}">
          <input type="checkbox" class="size-4 accent-jade" checked={on} onchange={() => alternar(e.id)} />
          <span class="min-w-0">
            <span class="flex items-baseline gap-2">
              <b class="font-semibold tabular-nums">{e.codigo}</b>
              <span class="truncate {destacada(e) ? 'font-medium' : 'text-tinta-2'}">a {e.destino.nombre}</span>
            </span>
            <span class="block truncate text-xs text-tinta-3">{e.bultos} {e.bultos === 1 ? 'bulto' : 'bultos'}, {e.contenido}, para {e.destinatario.nombre}</span>
          </span>
          <span class="flex shrink-0 flex-col items-end gap-1">
            {#if modo === 'bordo' && e.bajaAqui}
              <span class="rounded-full bg-tinta px-2 py-0.5 text-xs font-semibold text-papel">Baja aquí</span>
            {:else if modo === 'bodega' && !e.llegaADestino}
              <span class="rounded-full bg-ambar-suave px-2 py-0.5 text-xs font-semibold text-ambar">Transbordo</span>
            {/if}
            {#if e.porCobrar}<span class="rounded-full border border-linea-2 px-2 py-0.5 text-xs text-tinta-2">Por cobrar</span>{/if}
          </span>
        </label>
      </li>
    {/each}
  </ul>
</div>
