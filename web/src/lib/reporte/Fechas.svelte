<script lang="ts">
  /** Un día o un rango: con «Hasta» vacío, el reporte es del día de «Desde». */
  import Campo from '#lib/ui/Campo.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let {
    desde,
    hasta = null,
    rango = true,
    etiqueta,
    id,
    oncambio,
  }: {
    desde: string | null
    hasta?: string | null
    /** Falso: un solo día. */
    rango?: boolean
    etiqueta: string
    id: string
    oncambio: (desde: string | null, hasta: string | null) => void
  } = $props()
</script>

{#if rango}
  <fieldset class="grid grid-cols-2 gap-3 @lg:col-span-2 @lg:max-w-md">
    <legend class="mb-1.5 text-sm font-medium text-tinta-2">{etiqueta}</legend>
    <label class="flex flex-col gap-1">
      <span class="text-xs text-tinta-3">Desde</span>
      <input id="{id}-desde" type="date" class={control} value={desde ?? ''} onchange={(e) => oncambio(e.currentTarget.value || null, hasta)} />
    </label>
    <label class="flex flex-col gap-1">
      <span class="text-xs text-tinta-3">Hasta</span>
      <input id="{id}-hasta" type="date" class={control} min={desde ?? undefined} value={hasta ?? ''} onchange={(e) => oncambio(desde, e.currentTarget.value || null)} />
    </label>
  </fieldset>
{:else}
  <Campo {etiqueta} para={id}>
    <input {id} type="date" class={control} value={desde ?? ''} onchange={(e) => oncambio(e.currentTarget.value || null, e.currentTarget.value || null)} />
  </Campo>
{/if}
