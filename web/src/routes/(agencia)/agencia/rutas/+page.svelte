<script lang="ts">
  /**
   * Las rutas en las que vende la agencia. Se eligen al primer inicio y se
   * cambian cuando haga falta; valen para todos sus usuarios.
   */
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import { ventaAgencia as v } from '#lib/agencia/app/venta.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import { errorVenta } from '#lib/venta/api.ts'

  let marcadas = $state<number[]>([])
  let guardando = $state(false)
  let error = $state('')
  const primeraVez = $derived(v.primeraVez)

  function alternar(id: number, si: boolean) {
    marcadas = si ? [...marcadas, id] : marcadas.filter((m) => m !== id)
  }

  async function guardar() {
    guardando = true
    error = ''
    try {
      await v.guardarRutas(marcadas)
      avisos.exito('Rutas guardadas')
      await goto('/agencia', { replaceState: true })
    } catch (e) {
      error = errorVenta(e)?.error ?? 'No se pudieron guardar las rutas.'
    } finally {
      guardando = false
    }
  }

  onMount(async () => {
    try {
      if (!v.rutas) await v.cargarRutas()
      marcadas = [...v.elegidas]
    } catch (e) {
      error = errorVenta(e)?.error ?? 'No se pudieron cargar las rutas.'
    }
  })
</script>

<div class="flex flex-col gap-4">
  <p class="text-sm text-tinta-2">
    {primeraVez ? 'Elige las rutas en las que vende tu agencia. Puedes cambiarlas después.' : 'Las rutas en las que vende tu agencia. Valen para todos sus usuarios.'}
  </p>
  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if !v.rutas}
    {#if !error}<div class="h-56 animate-pulse rounded-lg bg-realce"></div>{/if}
  {:else}
    <ul class="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
      {#each v.rutas.rutas as r (r.id)}
        {@const si = marcadas.includes(r.id)}
        <li>
          <label class="flex cursor-pointer items-center gap-3 px-4 py-3 {si ? 'bg-jade-suave/40' : 'hover:bg-realce/60'}">
            <input type="checkbox" class="size-5 accent-jade" checked={si} onchange={(e) => alternar(r.id, e.currentTarget.checked)} />
            <span class="flex min-w-0 flex-col">
              <span class="letrero font-bold">{r.siglas}</span>
              <span class="truncate text-sm text-tinta-2">{r.nombre}</span>
            </span>
          </label>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex gap-2 bg-anden py-2">
    {#if !primeraVez}<Boton class="flex-1" onclick={() => history.back()}>Cancelar</Boton>{/if}
    <Boton variante="principal" class="flex-1" disabled={!marcadas.length} ocupado={guardando} onclick={guardar}>
      Guardar {marcadas.length === 1 ? '1 ruta' : `${marcadas.length} rutas`}
    </Boton>
  </div>
</div>
