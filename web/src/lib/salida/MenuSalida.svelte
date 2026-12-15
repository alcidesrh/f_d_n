<script lang="ts">
  /**
   * El menú de acciones de una salida. Recibe la fila del listado o solo el
   * id (desde el calendario): en ese caso la pide al abrirse. Quien lo usa
   * decide qué hace cada acción; el disparador lo pone él (`disparador`) o es
   * el botón de tres puntos.
   */
  import { DropdownMenu } from 'bits-ui'
  import type { Snippet } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { OpcionesSalidas, SalidaFila } from '#lib/dominio/salida/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { accionesDe, type AccionSalida } from './acciones.ts'
  import { fetchFila } from './api.ts'

  let { salida, opciones, conVer = true, onelegir, disparador, etiqueta = 'Acciones de la salida' }: {
    salida: SalidaFila | number
    opciones: OpcionesSalidas | null
    conVer?: boolean
    onelegir: (a: AccionSalida, fila: SalidaFila) => void
    disparador?: Snippet<[Record<string, unknown>]>
    etiqueta?: string
  } = $props()

  let fila = $state.raw<SalidaFila | null>(null)
  let error = $state('')
  const actual = $derived(typeof salida === 'number' ? fila : salida)
  const grupos = $derived(actual ? accionesDe(actual, opciones?.puede ?? null, conVer) : [])

  async function alAbrir(abierto: boolean) {
    if (!abierto || typeof salida !== 'number') return
    error = ''
    fila = null
    try {
      fila = await fetchFila(salida)
    } catch (e) {
      error = textoDeError(e)
    }
  }
</script>

<DropdownMenu.Root onOpenChange={alAbrir}>
  <DropdownMenu.Trigger aria-label={etiqueta}>
    {#snippet child({ props })}
      {#if disparador}{@render disparador(props)}{:else}
        <button {...props} type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta"><Icono nombre="more-vert" /></button>
      {/if}
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={12} class="z-50 max-h-[70dvh] w-64 overflow-y-auto rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
      {#if error}
        <p class="px-3 py-2 text-sm text-rojo">{error}</p>
      {:else if !actual}
        <p class="px-3 py-2 text-sm text-tinta-3">Cargando…</p>
      {/if}
      {#each grupos as g, i (i)}
        {#if i > 0}<DropdownMenu.Separator class="my-1 h-px bg-linea" />{/if}
        {#each g as a (a.accion)}
          <DropdownMenu.Item onSelect={() => actual && onelegir(a.accion, actual)} class="flex h-9 cursor-default items-center gap-3 rounded-md px-3 text-sm outline-none data-highlighted:bg-realce {a.peligro ? 'text-rojo' : ''}">
            <Icono nombre={a.icono} tam={19} />{a.etiqueta}
          </DropdownMenu.Item>
        {/each}
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
