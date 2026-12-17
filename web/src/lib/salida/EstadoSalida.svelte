<script lang="ts">
  /** El estado de una salida en una pastilla; atrasada y con la venta pausada, al lado y con su nombre. */
  import { etiquetaEstado } from '#lib/dominio/salida/filtro.ts'
  import type { EstadoSalida } from '#lib/dominio/salida/types.ts'

  let { estado, atrasada = false, pausada = false }: { estado: EstadoSalida; atrasada?: boolean; pausada?: boolean } = $props()
  const TONO: Record<EstadoSalida, string> = {
    iniciada: 'bg-jade text-sobre-jade',
    abordando: 'bg-jade-suave text-jade',
    programada: 'bg-realce text-tinta-2',
    finalizada: 'bg-transparent text-tinta-3 ring-1 ring-linea-2',
    cancelada: 'bg-rojo-suave text-rojo',
  }
</script>

<span class="inline-flex flex-wrap items-center gap-1">
  <span class="rounded-full px-2 py-px text-xs font-semibold whitespace-nowrap {TONO[estado]}">{etiquetaEstado(estado).etiqueta}</span>
  {#if atrasada}<span class="rounded-full bg-ambar-suave px-2 py-px text-xs font-semibold whitespace-nowrap text-ambar">Atrasada</span>{/if}
  {#if pausada}<span class="rounded-full bg-rojo-suave px-2 py-px text-xs font-semibold whitespace-nowrap text-rojo">Venta pausada</span>{/if}
</span>
