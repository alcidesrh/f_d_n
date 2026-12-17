<script lang="ts">
  /**
   * Elegir una ruta: un botón con la elegida que abre un buscador. Las rutas
   * se buscan en el servidor al escribir (palabras sueltas del origen, el
   * destino o el nombre) y se muestran agrupadas por la estación de salida.
   * Nunca se cargan todas.
   */
  import { Popover } from 'bits-ui'
  import { agruparRutas } from '#lib/dominio/salida/rutas.ts'
  import type { RutaOpcion } from '#lib/dominio/salida/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { buscarRutas } from './api.ts'

  let { valor, inicial = null, onelegir, deshabilitado = false, id, vacio = 'Elegir la ruta' }: { valor: number | null; inicial?: RutaOpcion | null; onelegir: (r: RutaOpcion) => void; deshabilitado?: boolean; id?: string; vacio?: string } = $props()
  let abierto = $state(false)
  let texto = $state('')
  let rutas = $state.raw<RutaOpcion[]>([])
  let cargando = $state(false)
  let elegida = $state.raw<RutaOpcion | null>(null)
  const actual = $derived(elegida?.id === valor ? elegida : inicial?.id === valor ? inicial : (rutas.find((r) => r.id === valor) ?? null))
  const grupos = $derived(agruparRutas(rutas, texto))

  let pedido = 0
  let pausa: ReturnType<typeof setTimeout> | undefined
  function buscar(q: string) {
    clearTimeout(pausa)
    pausa = setTimeout(async () => {
      const n = ++pedido
      cargando = true
      try {
        const r = await buscarRutas(q.trim(), valor !== null ? [valor] : [])
        if (n === pedido) rutas = r.items
      } catch {
        if (n === pedido) rutas = []
      } finally {
        if (n === pedido) cargando = false
      }
    }, 200)
  }
  $effect(() => {
    if (abierto) buscar(texto)
  })
  function elegir(r: RutaOpcion) {
    elegida = r
    onelegir(r)
    abierto = false
    texto = ''
  }
</script>

<Popover.Root bind:open={abierto}>
  <Popover.Trigger {id} disabled={deshabilitado} class="{control} flex items-center justify-between gap-2 text-left">
    <span class="truncate {actual ? '' : 'text-tinta-3'}">{actual?.nombre ?? vacio}</span>
    <Icono nombre="unfold-more" tam={18} class="text-tinta-3" />
  </Popover.Trigger>
  <Popover.Portal>
    <Popover.Content align="start" sideOffset={4} collisionPadding={12} class="z-[60] flex max-h-[min(26rem,70dvh)] w-[min(26rem,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-lg border border-linea bg-papel shadow-xl">
      <div class="border-b border-linea p-2">
        <!-- svelte-ignore a11y_autofocus -->
        <input bind:value={texto} type="search" autofocus placeholder="Palabras del origen o el destino" aria-label="Buscar la ruta" class="{control} h-9" />
      </div>
      <div class="overflow-y-auto p-1" aria-busy={cargando}>
        {#if !grupos.length}
          <p class="px-3 py-6 text-center text-sm text-tinta-3">{cargando ? 'Buscando…' : 'Ninguna ruta coincide.'}</p>
        {/if}
        {#each grupos as g (g.origen)}
          <p class="sticky top-0 bg-papel px-3 pt-2 pb-1 text-xs font-semibold text-tinta-3">Sale de {g.origen}</p>
          {#each g.rutas as r (r.id)}
            <button type="button" class="flex w-full flex-col rounded-md px-3 py-1.5 text-left hover:bg-realce focus-visible:bg-realce focus-visible:outline-none {r.id === valor ? 'bg-jade-suave' : ''}" onclick={() => elegir(r)}>
              <span class="text-sm font-medium">{r.nombre}</span>
              <span class="text-xs text-tinta-3">{r.origen} a {r.destino}, {r.paradas} paradas</span>
            </button>
          {/each}
        {/each}
      </div>
    </Popover.Content>
  </Popover.Portal>
</Popover.Root>
