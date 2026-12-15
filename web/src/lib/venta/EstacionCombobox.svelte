<script lang="ts">
  /**
   * Estación de «Sube en» o «Baja en»: se escribe para filtrar (sin tildes ni
   * mayúsculas, por nombre o departamento) y se elige de la lista, agrupada
   * por departamento con el propio primero. «Todas» quita el filtro.
   */
  import { Combobox } from 'bits-ui'
  import { control } from '#lib/ui/estilos.ts'

  type Estacion = { id: number; nombre: string; departamento?: string | null }
  let { valor, estaciones, propio = null, vacio = 'Todas', id, oncambio }: {
    valor: number | null
    estaciones: Estacion[]
    propio?: string | null
    vacio?: string
    id?: string
    oncambio: (id: number | null) => void
  } = $props()

  const TODAS = 'todas'
  const normal = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()

  let abierto = $state(false)
  /** Lo que se escribe; null mientras no se escribe y la casilla muestra la estación elegida. */
  let escrito = $state<string | null>(null)
  const etiqueta = $derived(estaciones.find((e) => e.id === valor)?.nombre ?? vacio)

  const grupos = $derived.by(() => {
    const terminos = normal(escrito ?? '').trim().split(/\s+/).filter(Boolean)
    const m = new Map<string, Estacion[]>()
    for (const e of estaciones) {
      if (!terminos.every((t) => normal(`${e.nombre} ${e.departamento ?? ''}`).includes(t))) continue
      const d = e.departamento ?? 'Otras'
      m.set(d, [...(m.get(d) ?? []), e])
    }
    return [...m].sort(([a], [b]) => (a === propio ? -1 : b === propio ? 1 : a.localeCompare(b)))
  })
</script>

<Combobox.Root
  type="single"
  value={valor == null ? TODAS : String(valor)}
  bind:open={abierto}
  inputValue={escrito ?? etiqueta}
  onValueChange={(v) => {
    escrito = null
    oncambio(v === TODAS || !v ? null : Number(v))
  }}>
  <div class="relative">
    <Combobox.Input
      {id}
      class="{control} pr-9"
      placeholder={vacio}
      autocomplete="off"
      oninput={(e) => {
        escrito = e.currentTarget.value
        abierto = true
      }}
      onfocus={(e) => {
        e.currentTarget.select()
        abierto = true
      }} />
  </div>
  <Combobox.Portal>
    <Combobox.Content
      sideOffset={4}
      class="z-50 max-h-80 w-[var(--bits-combobox-anchor-width)] min-w-56 overflow-y-auto rounded-md border border-linea bg-papel p-1 shadow-xl">
      {#if !escrito}
        <Combobox.Item value={TODAS} label={vacio} class="flex cursor-pointer rounded px-3 py-2 data-highlighted:bg-realce data-selected:font-semibold">{vacio}</Combobox.Item>
      {/if}
      {#each grupos as [dep, lista] (dep)}
        {#if grupos.length > 1}<p class="px-3 pt-2 pb-1 text-xs font-semibold text-tinta-3">{dep}</p>{/if}
        {#each lista as e (e.id)}
          <Combobox.Item value={String(e.id)} label={e.nombre} class="flex cursor-pointer rounded px-3 py-2 data-highlighted:bg-realce data-selected:font-semibold">{e.nombre}</Combobox.Item>
        {/each}
      {/each}
      {#if !grupos.length}
        <p class="px-3 py-2 text-sm text-tinta-2">Ninguna estación coincide.</p>
      {/if}
    </Combobox.Content>
  </Combobox.Portal>
</Combobox.Root>
