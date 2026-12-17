<script lang="ts">
  /** Estaciones agrupadas por departamento; el propio primero. */
  import { seleccion } from '#lib/ui/estilos.ts'

  type Estacion = { id: number; nombre: string; departamento?: string | null }
  let { valor, estaciones, propio = null, vacio = 'Todas', id, deshabilitado = false, oncambio }: {
    valor: number | null
    estaciones: Estacion[]
    propio?: string | null
    vacio?: string
    id?: string
    deshabilitado?: boolean
    oncambio: (id: number | null) => void
  } = $props()

  const grupos = $derived.by(() => {
    const m = new Map<string, Estacion[]>()
    for (const e of estaciones) {
      const d = e.departamento ?? 'Otras'
      m.set(d, [...(m.get(d) ?? []), e])
    }
    return [...m].sort(([a], [b]) => (a === propio ? -1 : b === propio ? 1 : a.localeCompare(b)))
  })
</script>

<select {id} class={seleccion} disabled={deshabilitado} value={valor ?? ''} onchange={(e) => oncambio(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
  <option value="">{vacio}</option>
  {#each grupos as [dep, lista] (dep)}
    {#if grupos.length > 1}
      <optgroup label={dep}>
        {#each lista as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
      </optgroup>
    {:else}
      {#each lista as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
    {/if}
  {/each}
</select>
