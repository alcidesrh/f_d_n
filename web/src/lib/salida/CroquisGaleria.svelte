<script lang="ts">
  /**
   * Elegir la distribución de asientos (molde de croquis, ADR-027): un botón
   * con la elegida que abre la galería de moldes, cada uno con su dibujo y
   * los buses que la tienen. Se busca por código de bus y se filtra por plantas.
   */
  import Croquis from '#lib/croquis/Croquis.svelte'
  import { etiquetaCroquis } from '#lib/dominio/salida/buses.ts'
  import type { BusOpcion, CroquisMolde } from '#lib/dominio/salida/types.ts'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const MAX_CODIGOS = 8
  const PLANTAS = [
    { id: 0, nombre: 'Todas' },
    { id: 1, nombre: 'Una planta' },
    { id: 2, nombre: 'Dos plantas' },
  ]

  let {
    valor,
    croquis,
    buses = [],
    etiqueta = 'Distribución de asientos',
    deshabilitado = false,
    onelegir,
    class: clase = '',
  }: { valor: number | null; croquis: readonly CroquisMolde[]; buses?: readonly BusOpcion[]; etiqueta?: string; deshabilitado?: boolean; onelegir: (id: number) => void; class?: string } = $props()

  let abierto = $state(false)
  let busqueda = $state('')
  let plantas = $state(0)

  const elegido = $derived(croquis.find((m) => m.id === valor) ?? null)
  const normalizar = (t: string) => t.trim().toLowerCase()
  const coincide = (codigo: string) => !!busqueda.trim() && normalizar(codigo).includes(normalizar(busqueda))

  const visibles = $derived(
    croquis
      .map((m) => ({
        molde: m,
        codigos: buses
          .filter((b) => b.croquisId === m.id)
          .map((b) => b.codigo)
          .sort((a, b) => Number(coincide(b)) - Number(coincide(a))),
      }))
      .filter((x) => !plantas || x.molde.plantas === plantas)
      .filter((x) => !busqueda.trim() || x.codigos.some(coincide)),
  )

  function elegir(id: number) {
    onelegir(id)
    abierto = false
  }
</script>

<button
  type="button"
  class="{control} flex min-w-0 items-center justify-between gap-2 text-left {clase}"
  disabled={deshabilitado}
  aria-label={etiqueta}
  onclick={() => (abierto = true)}>
  <span class="truncate {elegido ? '' : 'text-tinta-3'}">{elegido ? etiquetaCroquis(elegido) : 'Distribución…'}</span>
  <Icono nombre="airline-seat-recline-normal" tam={18} class="shrink-0 text-tinta-3" />
</button>

<Dialogo bind:abierto titulo="Elegir distribución de asientos" ancho="xl">
  <div class="sticky top-0 z-10 -mx-5 -mt-4 mb-4 flex flex-wrap items-center gap-3 border-b border-linea bg-papel px-5 py-3">
    <input type="search" class="{control} h-9 min-w-48 flex-1" placeholder="Buscar por código de bus" bind:value={busqueda} aria-label="Buscar por código de bus" />
    <Segmentado opciones={PLANTAS} valor={plantas} onelegir={(p) => (plantas = p)} etiqueta="Plantas" />
  </div>
  {#if !visibles.length}
    <p class="py-10 text-center text-tinta-3">{croquis.length ? 'Ninguna distribución coincide con la búsqueda.' : 'No hay distribuciones disponibles.'}</p>
  {:else}
    <ul class="grid grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-3">
      {#each visibles as { molde, codigos } (molde.id)}
        {@const activo = molde.id === valor}
        <li>
          <button
            type="button"
            class="flex h-full w-full flex-col overflow-hidden rounded-lg border text-left transition-colors hover:border-jade focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-jade {activo ? 'border-jade ring-2 ring-jade/25' : 'border-linea'}"
            aria-pressed={activo}
            onclick={() => elegir(molde.id)}>
            <div class="miniatura grid h-44 place-items-center overflow-hidden bg-realce" aria-hidden="true">
              <div class="miniatura-escala"><Croquis elementos={molde.elementos} tam="sm" /></div>
            </div>
            <div class="flex flex-1 flex-col gap-1 p-3">
              <div class="flex items-baseline justify-between gap-2">
                <strong class="text-sm">{molde.asientos} asientos</strong>
                <span class="text-xs text-tinta-3">{molde.plantas === 2 ? 'Dos plantas' : 'Una planta'}</span>
              </div>
              <span class="text-xs text-tinta-2">{molde.asientosB ? `${molde.asientos - molde.asientosB} clase A, ${molde.asientosB} clase B` : 'Solo clase A'}</span>
              <span class="mt-1 flex flex-wrap gap-1">
                {#each codigos.slice(0, MAX_CODIGOS) as c (c)}
                  <span class="rounded px-1.5 py-0.5 text-xs tabular-nums {coincide(c) ? 'bg-jade text-sobre-jade' : 'bg-realce text-tinta-2'}">{c}</span>
                {/each}
                {#if codigos.length > MAX_CODIGOS}<span class="px-1 py-0.5 text-xs text-tinta-3">y {codigos.length - MAX_CODIGOS} más</span>{/if}
              </span>
            </div>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</Dialogo>

<style>
  /* El croquis a escala para que entre en la tarjeta. */
  .miniatura-escala {
    zoom: 0.42;
    pointer-events: none;
  }
</style>
