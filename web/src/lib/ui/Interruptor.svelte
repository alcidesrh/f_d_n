<script lang="ts">
  /** Un sí o no que se aplica al momento (mostrar u ocultar algo). */
  import type { Snippet } from 'svelte'
  let { activo, oncambio, children }: { activo: boolean; oncambio: (v: boolean) => void; children: Snippet } = $props()
</script>

<label class="inline-flex cursor-pointer items-center gap-2 text-sm">
  <input type="checkbox" role="switch" class="peer sr-only" checked={activo} onchange={(e) => oncambio(e.currentTarget.checked)} />
  <span class="relative h-5 w-9 shrink-0 rounded-full bg-linea-2 transition-colors peer-checked:bg-jade peer-focus-visible:ring-3 peer-focus-visible:ring-jade/30 after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-papel after:shadow after:transition-transform peer-checked:after:translate-x-4" aria-hidden="true"></span>
  {@render children()}
</label>
