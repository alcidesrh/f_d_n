<script lang="ts">
  /** Mientras un administrador usa la cuenta de otra persona, se ve siempre de quién es y cómo volver. */
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'

  const s = $derived(acceso.datos?.suplantacion ?? null)
  const vence = $derived(s?.expira ? new Intl.DateTimeFormat('es-GT', { hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(s.expira)) : null)
</script>

{#if sesion.suplantando}
  <div class="flex flex-wrap items-center gap-x-4 gap-y-1 bg-ambar px-4 py-2 text-sm text-asfalto" role="status">
    <p class="flex-1">
      Estás usando la cuenta de <strong>{sesion.user}</strong>{#if vence}, hasta las {vence}{/if}.
      {#if s?.chat === 'lectura'}Su chat es solo de lectura.{:else if s?.chat === 'bloquear'}Su chat está cerrado para ti.{/if}
    </p>
    <button class="rounded-md bg-asfalto px-3 py-1 font-medium text-ambar-asfalto hover:brightness-125" onclick={() => sesion.terminarSuplantacion()}>Volver a mi cuenta</button>
  </div>
{/if}
