<script lang="ts">
  /** Barra fina de ocupación con su porcentaje; el tono marca baja o casi llena, y el texto lo dice también. */
  import { nivelOcupacion, porciento } from '#lib/dominio/tablero/formato.ts'

  let { valor, titulo, class: clase = '' }: { valor: number | null; titulo?: string; class?: string } = $props()
  const nivel = $derived(nivelOcupacion(valor))
  const relleno = $derived(nivel === 'alta' ? 'bg-jade' : nivel === 'baja' ? 'bg-ambar' : 'bg-tinta-2')
</script>

<div class="flex items-center gap-2 {clase}" title={titulo}>
  <div class="h-1.5 min-w-12 flex-1 overflow-hidden rounded-full bg-realce">
    <div class="h-full rounded-full {relleno}" style:width="{Math.round((valor ?? 0) * 100)}%"></div>
  </div>
  <span class="w-10 text-right text-sm tabular-nums {valor === null ? 'text-tinta-3' : ''}">{porciento(valor)}</span>
</div>
