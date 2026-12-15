<!--
  Hay una versión nueva de la app. No se aplica sola: recargar en medio de una
  venta la perdería. Va en la pila de avisos del shell (`Avisos.svelte`).
-->
<script lang="ts">
  import Icono from '#lib/ui/Icono.svelte'
  import { appInstalable } from './app.svelte.ts'
</script>

{#if appInstalable.versionNueva}
  <div class="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-md border border-linea bg-papel py-2 pr-2 pl-4 shadow-lg" role="status">
    <Icono nombre="system-update-alt" class="text-jade" />
    <p class="flex-1 text-sm">Hay una versión nueva de la app.</p>
    <button type="button" class="rounded px-2.5 py-1.5 text-sm text-tinta-2 hover:bg-realce" onclick={() => appInstalable.posponer()}>Después</button>
    <button type="button" class="rounded bg-jade px-3 py-1.5 text-sm font-semibold text-sobre-jade hover:brightness-110" onclick={() => appInstalable.actualizar()}>Actualizar</button>
  </div>
{/if}
