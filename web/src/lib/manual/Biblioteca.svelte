<script lang="ts">
  /**
   * La biblioteca del manual: los videos, imágenes y documentos subidos, para
   * elegir uno (`tipo` fija cuál) o administrarlos (sin `tipo`). Se suben
   * varios a la vez, por partes y con su avance. Un archivo que algún
   * tutorial usa no se elimina: dice dónde está.
   */
  import { normalizar } from '#lib/dominio/ayuda/reglas.ts'
  import { tamano } from '#lib/dominio/correo/modelo.ts'
  import type { Recurso, TipoRecurso } from '#lib/dominio/manual/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { urlRecurso } from './api.ts'
  import { editorManual as ed } from './editor.svelte.ts'

  let { tipo = null, oncerrar, onelegir }: { tipo?: TipoRecurso | null; oncerrar: () => void; onelegir?: (r: Recurso) => void } = $props()

  const NOMBRES: Record<TipoRecurso, string> = { imagen: 'una imagen', video: 'un video', documento: 'un documento' }
  const ACEPTA: Record<TipoRecurso | 'todos', string> = {
    imagen: 'image/jpeg,image/png,image/gif,image/webp',
    video: 'video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm',
    documento: '.pdf,.docx,.xlsx,.pptx,.txt,.csv',
    todos: 'image/jpeg,image/png,image/gif,image/webp,video/mp4,video/quicktime,video/webm,.mp4,.m4v,.mov,.webm,.pdf,.docx,.xlsx,.pptx,.txt,.csv',
  }
  const FILTROS: { id: TipoRecurso | 'todos'; nombre: string }[] = [
    { id: 'todos', nombre: 'Todos' },
    { id: 'video', nombre: 'Videos' },
    { id: 'imagen', nombre: 'Imágenes' },
    { id: 'documento', nombre: 'Documentos' },
  ]

  let busqueda = $state('')
  let filtro = $state<TipoRecurso | 'todos'>('todos')
  let selector = $state<HTMLInputElement | null>(null)
  let subidas = $state<{ clave: number; nombre: string; avance: number }[]>([])
  let borrar = $state<Recurso | null>(null)
  let clave = 0

  $effect(() => void ed.cargarRecursos())

  const lista = $derived.by(() => {
    const t = tipo ?? (filtro === 'todos' ? null : filtro)
    const palabras = normalizar(busqueda).split(/\s+/).filter(Boolean)
    return ed.recursos.filter((r) => (!t || r.tipo === t) && palabras.every((p) => normalizar(r.nombre).includes(p)))
  })

  const FECHA = new Intl.DateTimeFormat('es-GT', { dateStyle: 'medium', timeZone: 'America/Guatemala' })
  const usos = (r: Recurso) => (r.usos?.length ? `En ${r.usos.map((u) => u.titulo).join(', ')}` : 'Sin usar')
  const iconoDe = (r: Recurso) => (r.tipo === 'video' ? 'smart-display-outline' : r.mime === 'application/pdf' ? 'picture-as-pdf-outline' : 'description-outline')

  function elegir(r: Recurso) {
    if (!tipo || !onelegir) return
    onelegir(r)
  }

  /** Sube los elegidos uno tras otro; si se subió uno solo del tipo pedido, queda elegido. */
  async function alElegirArchivos(e: Event) {
    const input = e.currentTarget as HTMLInputElement
    const archivos = [...(input.files ?? [])]
    input.value = ''
    const subidos: Recurso[] = []
    for (const archivo of archivos) {
      const s = { clave: ++clave, nombre: archivo.name, avance: 0 }
      subidas = [...subidas, s]
      const r = await ed.subir(archivo, (f) => (subidas = subidas.map((x) => (x.clave === s.clave ? { ...x, avance: f } : x))))
      subidas = subidas.filter((x) => x.clave !== s.clave)
      if (r) subidos.push(r)
    }
    if (!tipo || !subidos.length) return
    const delTipo = subidos.filter((r) => r.tipo === tipo)
    if (delTipo.length < subidos.length) avisos.aviso(`Algún archivo no es ${NOMBRES[tipo]}: quedó en la biblioteca.`)
    if (archivos.length === 1 && delTipo.length === 1) elegir(delTipo[0]!)
  }
</script>

<Dialogo titulo={tipo ? `Elegir ${NOMBRES[tipo]}` : 'Biblioteca del manual'} ancho="xl" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-center gap-2">
      <label class="relative min-w-48 flex-1">
        <span class="sr-only">Buscar archivos</span>
        <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" bind:value={busqueda} placeholder="Buscar por nombre" class="{control} pl-9" />
      </label>
      {#if !tipo}<Segmentado opciones={FILTROS} valor={filtro} onelegir={(v) => (filtro = v)} etiqueta="Tipo de archivo" />{/if}
      <Boton variante="principal" icono="upload" onclick={() => selector?.click()}>Subir</Boton>
      <input bind:this={selector} type="file" class="hidden" multiple accept={ACEPTA[tipo ?? 'todos']} onchange={alElegirArchivos} />
    </div>
    <p class="text-xs text-tinta-2">Videos MP4, MOV o WebM hasta 500 MB. Imágenes JPG, PNG, GIF o WebP hasta 20 MB. PDF, Word, Excel, PowerPoint o texto hasta 50 MB.</p>

    {#each subidas as s (s.clave)}
      {@const pct = Math.round(s.avance * 100)}
      <div class="flex items-center gap-3 text-sm">
        <Icono nombre="upload-file-outline" tam={18} class="text-tinta-2" />
        <span class="min-w-0 flex-1 truncate">{s.nombre}</span>
        <span class="h-1.5 w-32 shrink-0 overflow-hidden rounded-full bg-realce" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Subiendo {s.nombre}">
          <span class="block h-full bg-jade transition-[width]" style:width="{pct}%"></span>
        </span>
        <span class="w-10 text-right tabular-nums text-tinta-2">{pct}%</span>
      </div>
    {/each}

    {#if lista.length}
      <div class="grid max-h-[55dvh] grid-cols-[repeat(auto-fill,minmax(11rem,1fr))] gap-3 overflow-y-auto">
        {#each lista as r (r.id)}
          <div class="flex flex-col overflow-hidden rounded-lg border border-linea bg-papel">
            <button type="button" class="grid aspect-video place-items-center bg-realce text-tinta-2 enabled:hover:opacity-90" disabled={!tipo} aria-label={tipo ? `Elegir ${r.nombre}` : r.nombre} onclick={() => elegir(r)}>
              {#if r.tipo === 'imagen'}<img src={urlRecurso(r)} alt="" loading="lazy" class="size-full object-cover" />{:else}<Icono nombre={iconoDe(r)} tam={36} />{/if}
            </button>
            <div class="min-w-0 px-3 pt-2">
              <p class="truncate text-sm font-medium" title={r.nombre}>{r.nombre}</p>
              <p class="text-xs text-tinta-2">{tamano(r.tamano)}, {FECHA.format(new Date(r.creadoEn))}</p>
              <p class="truncate text-xs text-tinta-3" title={usos(r)}>{usos(r)}</p>
            </div>
            <div class="mt-auto flex items-center justify-end gap-1 p-2">
              <a href={urlRecurso(r)} target="_blank" rel="noopener" class="grid size-8 place-items-center rounded text-tinta-2 hover:bg-realce" title="Abrir" aria-label="Abrir {r.nombre}"><Icono nombre="open-in-new" tam={18} /></a>
              {#if !r.usos?.length}
                <button type="button" class="grid size-8 place-items-center rounded text-tinta-2 hover:bg-rojo-suave hover:text-rojo" title="Eliminar" aria-label="Eliminar {r.nombre}" onclick={() => (borrar = r)}><Icono nombre="delete-outline" tam={18} /></button>
              {/if}
              {#if tipo}<Boton tam="sm" onclick={() => elegir(r)}>Elegir</Boton>{/if}
            </div>
          </div>
        {/each}
      </div>
    {:else}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">
        {ed.recursos.length ? 'Ningún archivo coincide con la búsqueda.' : 'La biblioteca está vacía. Suba el primer archivo con «Subir».'}
      </p>
    {/if}
  </div>
</Dialogo>

{#if borrar}
  {@const r = borrar}
  <Confirmar titulo="¿Eliminar este archivo?" accion="Eliminar" variante="peligro" onaceptar={() => (void ed.eliminarRecurso(r.id), (borrar = null))} oncerrar={() => (borrar = null)}>
    <p>Se elimina <strong class="text-tinta">{r.nombre}</strong> de la biblioteca. No se puede deshacer.</p>
  </Confirmar>
{/if}
