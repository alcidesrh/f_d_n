<script lang="ts">
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import VersionNueva from '#lib/pwa/VersionNueva.svelte'
  import Icono from './Icono.svelte'

  const ICONO = { exito: 'check-circle', aviso: 'warning', error: 'error', info: 'info' } as const
  const TONO = { exito: 'text-jade', aviso: 'text-ambar', error: 'text-rojo', info: 'text-tinta-2' } as const
</script>

<div class="pointer-events-none fixed inset-x-0 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-[60] flex flex-col items-center gap-2 px-3 md:bottom-5" aria-live="polite">
  <VersionNueva />
  {#each avisos.lista as a (a.id)}
    <div class="pointer-events-auto flex w-full max-w-md items-start gap-3 rounded-md bg-asfalto px-4 py-3 text-sobre-asfalto shadow-lg ring-1 ring-white/10" role={a.tono === 'error' ? 'alert' : 'status'}>
      <Icono nombre={ICONO[a.tono]} class="{TONO[a.tono]} mt-0.5 brightness-125" />
      <p class="flex-1 whitespace-pre-line">{a.texto}</p>
      {#if a.accion}
        <button class="-my-1 shrink-0 rounded px-2 py-1 text-sm font-semibold text-jade brightness-125 hover:bg-white/10" onclick={() => (avisos.cerrar(a.id), a.accion?.hacer())}>{a.accion.texto}</button>
      {/if}
      <button class="-my-1 -mr-2 grid size-8 place-items-center rounded text-sobre-asfalto-3 hover:text-white" aria-label="Cerrar aviso" onclick={() => avisos.cerrar(a.id)}>
        <Icono nombre="close" tam={18} />
      </button>
    </div>
  {/each}
</div>
