<script lang="ts">
  /** El estado de una encomienda como pastilla: el mismo tono en la lista, el detalle y las bodegas. */
  import { etiquetaEstado } from '#lib/dominio/encomienda/reglas.ts'

  let { estado, class: clase = '' }: { estado: string; class?: string } = $props()

  const TONOS: Record<string, string> = {
    recibida: 'bg-realce text-tinta',
    embarcada: 'bg-realce text-tinta',
    transito: 'bg-ambar-suave text-ambar',
    desembarcada: 'bg-tinta text-papel',
    entregada: 'bg-jade-suave text-jade',
    anulada: 'bg-rojo-suave text-rojo line-through',
  }
</script>

<span class="inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap {TONOS[estado] ?? 'bg-realce text-tinta-3'} {clase}">{etiquetaEstado(estado)}</span>
