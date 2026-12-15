<script lang="ts">
  /**
   * Tomar el croquis de otro bus. Los buses con la misma distribución van en
   * una sola tarjeta; se busca por código de bus.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { esAsiento } from '#lib/dominio/croquis/model.ts'
  import type { PlantillaCroquis } from '#lib/dominio/croquis/types.ts'
  import Croquis from '#lib/croquis/Croquis.svelte'
  import { fetchPlantillas } from '#lib/croquis/api.ts'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let { excluirBusId = null, onelegir, oncerrar }: { excluirBusId?: number | null; onelegir: (p: PlantillaCroquis) => void; oncerrar: () => void } = $props()

  const MAX_CODIGOS = 8
  let plantillas = $state.raw<PlantillaCroquis[]>([])
  let cargando = $state(true)
  let error = $state('')
  let busqueda = $state('')
  let plantas = $state('0')

  fetchPlantillas()
    .then((p) => (plantillas = p))
    .catch((e) => (error = textoDeError(e)))
    .finally(() => (cargando = false))

  const norm = (t: string) => t.trim().toLocaleLowerCase()
  const coincide = (codigo: string) => !!norm(busqueda) && norm(codigo).includes(norm(busqueda))
  const visibles = $derived(
    plantillas
      .map((p) => ({ ...p, buses: p.buses.filter((b) => b.id !== excluirBusId) }))
      .filter((p) => p.buses.length && (plantas === '0' || p.plantas === Number(plantas)) && (!norm(busqueda) || p.buses.some((b) => coincide(b.codigo))))
      .map((p) => ({ ...p, buses: [...p.buses].sort((a, b) => Number(coincide(b.codigo)) - Number(coincide(a.codigo))) })),
  )

  function clases(p: PlantillaCroquis) {
    const asientos = p.elementos.filter(esAsiento)
    const b = asientos.filter((a) => a.clase === 'B').length
    return b ? `${asientos.length - b} de clase A y ${b} de clase B` : 'Solo clase A'
  }
</script>

<Dialogo titulo="Usar el croquis de otro bus" ancho="xl" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-3">
      <label class="relative min-w-56 flex-1">
        <span class="sr-only">Buscar por código de bus</span>
        <Icono nombre="search" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <!-- svelte-ignore a11y_autofocus -->
        <input type="search" class="{control} pl-9" placeholder="Buscar por código de bus" autofocus bind:value={busqueda} />
      </label>
      <Segmentado etiqueta="Plantas" opciones={[{ id: '0', nombre: 'Todas' }, { id: '1', nombre: 'Una planta' }, { id: '2', nombre: 'Dos plantas' }]} valor={plantas} onelegir={(v) => (plantas = v)} />
    </div>

    {#if error}
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
    {:else if cargando}
      <div class="grid grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3" aria-hidden="true">
        {#each [0, 1, 2, 3] as i (i)}<div class="h-60 animate-pulse rounded-lg bg-realce"></div>{/each}
      </div>
    {:else if !visibles.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">
        {plantillas.length ? 'Ningún croquis coincide con la búsqueda.' : 'Todavía no hay otros buses con croquis.'}
      </p>
    {:else}
      <ul class="grid max-h-[60dvh] grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3 overflow-y-auto">
        {#each visibles as p (p.firma)}
          <li>
            <button type="button" class="flex h-full w-full flex-col gap-3 rounded-lg border border-linea bg-papel p-3 text-left hover:border-jade focus-visible:border-jade" onclick={() => (onelegir(p), oncerrar())}>
              <div class="pointer-events-none flex max-h-56 justify-center overflow-hidden" aria-hidden="true">
                <Croquis elementos={p.elementos} tam="sm" />
              </div>
              <div class="flex flex-col gap-1">
                <span class="flex items-baseline justify-between gap-2">
                  <strong class="text-sm">{p.asientos} asientos</strong>
                  <span class="text-xs text-tinta-3">{p.plantas === 2 ? 'Dos plantas' : 'Una planta'}</span>
                </span>
                <span class="text-xs text-tinta-2">{clases(p)}</span>
                <span class="mt-1 flex flex-wrap gap-1">
                  {#each p.buses.slice(0, MAX_CODIGOS) as b (b.id)}
                    <span class="rounded px-1.5 py-0.5 text-xs tabular-nums {coincide(b.codigo) ? 'bg-jade-suave text-jade' : 'bg-realce text-tinta-2'}">{b.codigo}</span>
                  {/each}
                  {#if p.buses.length > MAX_CODIGOS}<span class="px-1.5 py-0.5 text-xs text-tinta-3">y {p.buses.length - MAX_CODIGOS} más</span>{/if}
                </span>
              </div>
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</Dialogo>
