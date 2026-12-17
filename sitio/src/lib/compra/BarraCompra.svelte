<script lang="ts">
  /**
   * Barra fija abajo mientras se eligen asientos: lo elegido de cada sentido,
   * el total y «Pagar asientos», el único botón naranja de la página.
   */
  import { fly } from 'svelte/transition'
  import { quetzales } from '#lib/dominio/modelo.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { viaje } from './viaje.svelte.ts'

  let { ocupado, alPagar, alCancelar }: { ocupado: boolean; alPagar: () => void; alCancelar: () => void } = $props()
  const lengua = usarIdioma()
  const resumen = $derived(viaje.sentidos.map((s) => ({ sentido: s, numeros: viaje.elegida[s]?.asientos.map((a) => a.numero).join(', ') ?? '' })))
  const quieto = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
</script>

<div
  class="fixed inset-x-0 bottom-0 z-30 border-t border-linea bg-papel/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-10px_30px_-12px_oklch(0.30_0.085_258/0.25)] backdrop-blur"
  transition:fly={{ y: 80, duration: quieto ? 0 : 240 }}
>
  <div class="contenedor flex items-center gap-3 py-3">
    <div class="min-w-0 flex-1">
      {#if viaje.cantidad > 0}
        <div class="flex items-baseline gap-2">
          <span class="cifras text-2xl font-bold text-flota">{quetzales(viaje.totalCentavos, lengua.region)}</span>
          <span class="text-sm text-grava">{lengua.t('barra.asientos', viaje.cantidad, { n: viaje.cantidad })}</span>
        </div>
        <p class="truncate text-sm text-grava">
          {#each resumen as r, i (r.sentido)}
            {#if i}<span aria-hidden="true">, </span>{/if}<span class="font-medium text-tinta">{lengua.t(`salidas.${r.sentido}`)}</span>
            <span class="cifras">{r.numeros || '—'}</span>
          {/each}
        </p>
      {:else}
        <p class="text-sm font-medium">{lengua.t('barra.elijaAsientos')}</p>
      {/if}
      {#if viaje.falta && viaje.cantidad > 0}
        <p id="barra-falta" class="text-sm font-medium text-naranja-2">{lengua.t(viaje.falta === 'regreso' ? 'barra.faltaRegreso' : 'barra.faltaIda')}</p>
      {/if}
    </div>
    <button type="button" class="btn btn-texto shrink-0 max-sm:px-2" disabled={ocupado} onclick={alCancelar}>
      <Icono nombre="cerrar" tam={18} /><span class="max-sm:sr-only">{lengua.t('barra.cancelar')}</span>
    </button>
    <button
      type="button"
      class="btn btn-compra shrink-0 px-5 py-3 text-base"
      disabled={!!viaje.falta || ocupado}
      aria-describedby={viaje.falta && viaje.cantidad > 0 ? 'barra-falta' : undefined}
      onclick={alPagar}
    >
      <Icono nombre="candado" tam={18} />{ocupado ? lengua.t('barra.apartando') : lengua.t('barra.pagar')}
    </button>
  </div>
</div>
