<script lang="ts">
  /** El cambio contra el periodo anterior: flecha, cifra y si es bueno o malo para el negocio (en texto para lectores de pantalla). */
  import type { Variacion } from '#lib/dominio/tablero/formato.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { v, oscuro = false, class: clase = '' }: { v: Variacion | null; oscuro?: boolean; class?: string } = $props()
  const TONO = { buena: 'text-jade', mala: 'text-rojo', neutra: 'text-tinta-3' } as const
  /** Sobre el asfalto, los mismos tonos aclarados para que se lean. */
  const TONO_OSCURO = { buena: 'text-jade-asfalto', mala: 'text-rojo-asfalto', neutra: 'text-sobre-asfalto/55' } as const
  const FLECHA = { sube: 'arrow-upward', baja: 'arrow-downward', igual: 'remove' } as const
  const LECTURA = { buena: 'mejor', mala: 'peor', neutra: 'igual' } as const
</script>

{#if v}
  <span class="inline-flex items-center gap-0.5 text-sm font-medium tabular-nums {(oscuro ? TONO_OSCURO : TONO)[v.valoracion]} {clase}">
    <Icono nombre={FLECHA[v.tendencia]} tam={15} />{v.texto}<span class="sr-only"> ({LECTURA[v.valoracion]})</span>
  </span>
{/if}
