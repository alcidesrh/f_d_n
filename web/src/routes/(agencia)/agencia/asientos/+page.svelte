<script lang="ts">
  /**
   * Croquis de la salida elegida (`?tramo=ida|regreso`). La salida ya se
   * eligió en la pantalla anterior: aquí solo se tocan los asientos libres; en
   * el regreso, tantos como en la ida. Abajo, cuántos y cuánto.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import { ventaAgencia as v, type TipoTramo } from '#lib/agencia/app/venta.svelte.ts'
  import Croquis from '#lib/croquis/Croquis.svelte'
  import Leyenda from '#lib/croquis/Leyenda.svelte'
  import { horaDeSalida, nombreRuta } from '#lib/dominio/agencia/app-venta.ts'
  import { conteosPorEstado, fecha, hora } from '#lib/dominio/venta/modelo.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import { vibrar } from '#lib/pwa/telefono.svelte.ts'

  const tipo = $derived<TipoTramo>(page.url.searchParams.get('tramo') === 'regreso' ? 'regreso' : 'ida')
  const tramo = $derived(v.tramos[tipo])
  const estado = $derived(v.estadoAsiento(tipo))
  const maximo = $derived(v.maximo('regreso'))

  const puedeSeguir = $derived.by(() => {
    const t = tramo
    if (!t || !t.seleccion.length || !t.cotizacion || t.errorCotizacion) return false
    return tipo === 'ida' || t.seleccion.length === maximo
  })

  const atras = () => goto(tipo === 'regreso' ? '/agencia/regreso' : '/agencia')
  const siguiente = () => goto(tipo === 'ida' && v.idaYVuelta ? '/agencia/regreso' : '/agencia/detalle')

  onMount(() => {
    if (!v.tramos[tipo]) {
      void goto('/agencia', { replaceState: true })
      return
    }
    // Al volver a esta pantalla los asientos pudieron venderse en otro lado.
    void v.refrescarOcupacion(tipo).catch(() => undefined)
  })
</script>

{#if tramo}
  <div class="flex flex-1 flex-col gap-4">
    <header class="flex items-baseline justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs text-tinta-3">{tipo === 'regreso' ? 'Regreso' : v.idaYVuelta ? 'Ida' : 'Viaje'} · {fecha(horaDeSalida(tramo.salida))}</p>
        <p class="truncate font-semibold">{nombreRuta(tramo.salida.ruta)}</p>
      </div>
      <span class="letrero text-2xl font-bold tabular-nums">{hora(horaDeSalida(tramo.salida))}</span>
    </header>

    {#if tipo === 'regreso'}
      <p class="rounded-md bg-ambar-suave px-3 py-2 text-sm text-ambar">Elige {maximo} {maximo === 1 ? 'asiento' : 'asientos'}, como en la ida.</p>
    {/if}

    {#if !tramo.detalle}
      {#if tramo.errorCotizacion}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{tramo.errorCotizacion}</p>
      {:else}
        <div class="h-96 animate-pulse rounded-lg bg-realce"></div>
      {/if}
    {:else}
      <div class="overflow-x-auto rounded-lg border border-linea bg-papel p-4">
        <Croquis elementos={tramo.detalle.croquis} {estado} interactivo onasiento={(a) => {
          if (a.id == null) return
          v.alternarAsiento(tipo, a.id)
          void vibrar('toque')
        }} />
      </div>
      <Leyenda estados={['disponible', 'seleccionado', 'ocupado', 'ocupado-agencia', 'ocupado-web', 'reservado']} conteos={conteosPorEstado(tramo.detalle.croquis, estado)} />
      {#if tramo.errorCotizacion}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{tramo.errorCotizacion}</p>{/if}
    {/if}

    <footer class="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mt-auto flex items-center justify-between gap-3 rounded-lg bg-asfalto px-4 py-2.5 text-sobre-asfalto shadow-lg">
      <span class="flex flex-col leading-tight">
        <span class="text-xs text-sobre-asfalto/70">{tramo.seleccion.length} {tramo.seleccion.length === 1 ? 'asiento' : 'asientos'}</span>
        <span class="letrero text-xl font-bold text-jade-asfalto tabular-nums">{tramo.cotizacion?.total.texto ?? '—'}</span>
      </span>
      <span class="flex gap-2">
        <button type="button" class="h-12 rounded-md px-3 text-sobre-asfalto hover:bg-white/10" onclick={atras}>Atrás</button>
        <Boton variante="principal" tam="lg" disabled={!puedeSeguir} onclick={siguiente}>Siguiente</Boton>
      </span>
    </footer>
  </div>
{/if}
