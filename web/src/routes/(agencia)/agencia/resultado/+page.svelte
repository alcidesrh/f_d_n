<script lang="ts">
  /**
   * Cómo terminó la venta: si se registró, a quién se envió el boleto y el
   * enlace a la venta en «Ventas». Si un tramo no se pudo vender, el motivo y
   * reintentar (lo ya vendido no se repite).
   */
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import { ventaAgencia as v } from '#lib/agencia/app/venta.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const r = $derived(v.resultado)
  const titulo = $derived.by(() => {
    if (!r) return ''
    if (!r.error) return r.ventas.length > 1 ? 'Ida y regreso vendidos' : 'Venta registrada'
    return r.ventas.length ? 'Se vendió solo una parte' : 'No se pudo vender'
  })

  function nueva() {
    v.nuevaVenta()
    void goto('/agencia')
  }

  onMount(() => {
    if (!v.resultado) void goto('/agencia', { replaceState: true })
  })
</script>

{#if r}
  <div class="flex flex-col items-center gap-5 py-6 text-center">
    <span class="grid size-20 place-items-center rounded-full {r.error ? 'bg-rojo-suave text-rojo' : 'bg-jade-suave text-jade'}">
      <Icono nombre={r.error ? 'error' : 'check'} tam={44} />
    </span>
    <h2 class="letrero text-3xl font-bold">{titulo}</h2>

    {#if r.error}<p class="w-full rounded-md bg-rojo-suave p-3 text-left text-sm text-rojo" role="alert">{r.error}</p>{/if}
    {#if r.correo}<p class="text-sm text-tinta-2">Enviamos el boleto a <span class="font-semibold break-all text-tinta">{r.correo}</span>.</p>{/if}
    {#if r.errorCorreo}<p class="w-full rounded-md bg-ambar-suave p-3 text-left text-sm text-ambar">{r.errorCorreo} Puedes enviarlo desde Ventas.</p>{/if}

    {#if r.ventas.length}
      <ul class="flex w-full flex-col gap-2">
        {#each r.ventas as venta (venta.id)}
          <li>
            <a href="/agencia/ventas?venta={venta.id}" class="flex items-center justify-between gap-3 rounded-lg border border-linea bg-papel px-4 py-3 text-left hover:bg-realce/60">
              <span class="flex flex-col">
                <span class="text-sm text-tinta-2">Venta</span>
                <span class="letrero text-xl font-bold tabular-nums">#{venta.id}</span>
              </span>
              <span class="flex items-center gap-1 text-sm text-jade">Ver en ventas<Icono nombre="chevron-right" tam={18} /></span>
            </a>
          </li>
        {/each}
      </ul>
    {/if}

    <div class="flex w-full flex-col gap-2 pt-2">
      {#if r.error}<Boton variante="principal" tam="lg" href="/agencia/detalle">Reintentar</Boton>{/if}
      <Boton variante={r.error ? 'normal' : 'principal'} tam="lg" onclick={nueva}>Nueva venta</Boton>
    </div>
  </div>
{/if}
