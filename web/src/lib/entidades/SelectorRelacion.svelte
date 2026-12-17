<script lang="ts">
  /**
   * Elegir uno o varios registros de otra entidad (o de una lista fija). Las
   * entidades chicas se cargan enteras y se filtran al escribir; las de muchos
   * registros (usuarios, rutas, trayectos, enclaves) buscan en el servidor y
   * piden aparte la etiqueta de lo ya elegido, igual que una columna marcada
   * con «Autocompletar» en su configuración (`buscarEnServidor`).
   */
  import { Combobox } from 'bits-ui'
  import { untrack } from 'svelte'
  import { esBusquedaRemota } from '#lib/dominio/entidades/listado.ts'
  import { normalizar } from '#lib/dominio/texto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { buscarOpciones, opcionesDe, type Opcion } from './api.ts'

  let {
    destino = null,
    opciones: fijas = null,
    valor,
    multiple = false,
    onelegir,
    id,
    placeholder = 'Elige…',
    invalido = false,
    deshabilitado = false,
    limpiable = true,
    buscarEnServidor = false,
  }: {
    destino?: string | null
    opciones?: Opcion[] | null
    valor: string | null | string[]
    multiple?: boolean
    onelegir: (v: string | null | string[]) => void
    id?: string
    placeholder?: string
    invalido?: boolean
    deshabilitado?: boolean
    limpiable?: boolean
    buscarEnServidor?: boolean
  } = $props()

  const remota = $derived(!fijas && !!destino && (buscarEnServidor || esBusquedaRemota(destino)))
  const elegidos = $derived(multiple ? ((valor as string[] | null) ?? []) : valor ? [valor as string] : [])

  let todas = $state.raw<Opcion[]>([])
  let encontradas = $state.raw<Opcion[]>([])
  let conocidas = $state.raw<Map<string, string>>(new Map())
  let escrito = $state('')
  let abierto = $state(false)
  let cargando = $state(false)
  let error = $state('')
  let consulta = 0
  let espera: ReturnType<typeof setTimeout> | undefined

  const recordar = (ops: Opcion[]) => {
    const m = new Map(conocidas)
    for (const o of ops) m.set(o.valor, o.etiqueta)
    conocidas = m
  }

  $effect(() => {
    const f = fijas
    const d = destino
    const r = remota
    untrack(() => {
      error = ''
      if (f) {
        todas = f
        recordar(f)
        return
      }
      if (!d || r) return
      cargando = true
      opcionesDe(d)
        .then((ops) => {
          todas = ops
          recordar(ops)
        })
        .catch(() => (error = 'No se pudieron cargar las opciones.'))
        .finally(() => (cargando = false))
    })
  })

  // Etiquetas de lo ya elegido en una entidad remota.
  $effect(() => {
    const faltan = elegidos.filter((v) => !untrack(() => conocidas).has(v))
    if (!remota || !destino || faltan.length === 0) return
    buscarOpciones(destino, { ids: faltan, limite: faltan.length })
      .then(recordar)
      .catch(() => {})
  })

  function alEscribir(t: string) {
    escrito = t
    if (!remota || !destino) return
    clearTimeout(espera)
    const n = ++consulta
    cargando = true
    espera = setTimeout(async () => {
      try {
        const r = await buscarOpciones(destino!, { buscar: t.trim() || undefined })
        if (n !== consulta) return
        encontradas = r
        recordar(r)
      } catch {
        if (n === consulta) encontradas = []
      } finally {
        if (n === consulta) cargando = false
      }
    }, 300)
  }

  // Al abrir una remota sin haber buscado, trae las primeras.
  let buscoAlAbrir = false
  $effect(() => {
    if (!abierto) {
      buscoAlAbrir = false
      untrack(() => (escrito = ''))
      return
    }
    if (remota && !buscoAlAbrir) {
      buscoAlAbrir = true
      untrack(() => alEscribir(''))
    }
  })

  const visibles = $derived.by(() => {
    const base = remota ? encontradas : todas
    const q = normalizar(escrito.trim())
    const filtradas = remota || !q ? base : base.filter((o) => normalizar(o.etiqueta).includes(q))
    return filtradas.slice(0, 80)
  })

  const etiquetaDe = (v: string) => conocidas.get(v) ?? (cargando ? '…' : v)
  const textoSimple = $derived(!multiple && elegidos[0] ? etiquetaDe(elegidos[0]) : '')

  function quitar(v: string) {
    onelegir(elegidos.filter((x) => x !== v))
  }
</script>

<div class="flex flex-col gap-2">
  {#if multiple && elegidos.length}
    <ul class="flex flex-wrap gap-1.5" aria-label="Elegidos">
      {#each elegidos as v (v)}
        <li class="flex h-8 items-center gap-1 rounded-full border border-linea-2 bg-realce pr-1 pl-3 text-sm">
          <span class="max-w-56 truncate">{etiquetaDe(v)}</span>
          {#if !deshabilitado}
            <button type="button" class="grid size-6 place-items-center rounded-full text-tinta-2 hover:bg-linea hover:text-tinta" aria-label="Quitar {etiquetaDe(v)}" onclick={() => quitar(v)}>
              <Icono nombre="close" tam={16} />
            </button>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}

  {#snippet contenido()}
    <div class="relative">
      <Combobox.Input
        {id}
        class="{control} pr-16"
        placeholder={multiple && elegidos.length ? 'Agregar…' : placeholder}
        aria-invalid={invalido || undefined}
        autocomplete="off"
        oninput={(e) => alEscribir(e.currentTarget.value)}
        onfocus={(e) => e.currentTarget.select()} />
      <div class="absolute inset-y-0 right-1 flex items-center gap-0.5">
        {#if cargando}
          <span class="mr-1 size-4 animate-spin rounded-full border-2 border-tinta-3 border-r-transparent"></span>
        {:else if !multiple && elegidos.length && limpiable && !deshabilitado}
          <button type="button" class="grid size-8 place-items-center rounded text-tinta-3 hover:text-tinta" aria-label="Quitar la elección" onclick={() => onelegir(null)}>
            <Icono nombre="close" tam={18} />
          </button>
        {/if}
        <Combobox.Trigger class="grid size-8 place-items-center rounded text-tinta-3 hover:text-tinta" aria-label="Ver opciones">
          <Icono nombre="expand-more" tam={20} />
        </Combobox.Trigger>
      </div>
    </div>
    <Combobox.Portal>
      <Combobox.Content sideOffset={4} class="z-50 max-h-72 w-[var(--bits-combobox-anchor-width)] min-w-56 overflow-y-auto rounded-md border border-linea bg-papel p-1 shadow-xl">
        {#each visibles as o (o.valor)}
          <Combobox.Item value={o.valor} label={o.etiqueta} class="flex cursor-pointer items-center justify-between gap-2 rounded px-3 py-2 text-sm data-highlighted:bg-realce">
            {#snippet children({ selected })}
              <span class="truncate">{o.etiqueta}</span>
              {#if selected}<Icono nombre="check" tam={18} class="text-jade" />{/if}
            {/snippet}
          </Combobox.Item>
        {:else}
          <div class="px-3 py-2 text-sm text-tinta-2">
            {#if error}{error}{:else if cargando}Buscando…{:else if remota && !escrito.trim()}Escribe para buscar.{:else}Nada coincide con lo que escribiste.{/if}
          </div>
        {/each}
      </Combobox.Content>
    </Combobox.Portal>
  {/snippet}

  {#if multiple}
    <Combobox.Root type="multiple" value={elegidos} onValueChange={(v) => onelegir(v)} bind:open={abierto} disabled={deshabilitado} items={visibles.map((o) => ({ value: o.valor, label: o.etiqueta }))}>
      {@render contenido()}
    </Combobox.Root>
  {:else}
    <Combobox.Root
      type="single"
      value={elegidos[0] ?? ''}
      onValueChange={(v) => ((escrito = ''), onelegir(v || null))}
      bind:open={abierto}
      disabled={deshabilitado}
      inputValue={textoSimple}
      items={visibles.map((o) => ({ value: o.valor, label: o.etiqueta }))}>
      {@render contenido()}
    </Combobox.Root>
  {/if}
</div>
