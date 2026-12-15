<script lang="ts">
  /**
   * Edición del manual de uso (ADR-083), con `manual.editar`. A un lado el
   * índice (arrastrar ordena y anida; un tutorial no lleva nada dentro y nada
   * se quita arrastrando) con «Tema» y «Tutorial» para crear; al otro, la
   * entrada elegida. La biblioteca de archivos se administra desde arriba.
   * Salir o cambiar de entrada con cambios sin guardar pide confirmación.
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import { filas, iconoDe, recorrer } from '#lib/dominio/manual/reglas.ts'
  import type { EntradaDetalle, TipoEntrada } from '#lib/dominio/manual/tipos.ts'
  import { fetchEntrada } from '#lib/manual/api.ts'
  import Biblioteca from '#lib/manual/Biblioteca.svelte'
  import { editorManual as ed } from '#lib/manual/editor.svelte.ts'
  import EditorEntrada from '#lib/manual/EditorEntrada.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Esquema from '#lib/ui/Esquema.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import Icono from '#lib/ui/Icono.svelte'

  const id = $derived(page.params.id ? Number(page.params.id) : null)
  const filasArbol = $derived(filas(ed.arbol))
  const esTutorial = (fila: number) => ed.porId.get(fila)?.tipo === 'tutorial'

  let biblioteca = $state(false)
  let sucio = $state(false)
  let detalle = $state.raw<EntradaDetalle | null>(null)
  let cargandoEntrada = $state(false)
  let errorEntrada = $state('')

  $effect(() => void ed.cargar())

  let pedido = 0
  async function cargarDetalle(actual: number | null) {
    const n = ++pedido
    errorEntrada = ''
    if (actual === null) {
      detalle = null
      return
    }
    cargandoEntrada = true
    try {
      const r = await fetchEntrada(actual)
      if (n === pedido) detalle = r
    } catch (e) {
      if (n !== pedido) return
      detalle = null
      errorEntrada = textoDeError(e)
    } finally {
      if (n === pedido) cargandoEntrada = false
    }
  }

  $effect(() => {
    const actual = id
    sucio = false
    void cargarDetalle(actual)
  })

  // ── Cambios sin guardar ────────────────────────────────────────────────
  /** A dónde se quería ir con cambios sin guardar; `sinPreguntar` deja pasar tras confirmar o eliminar. */
  let pendiente = $state<string | null>(null)
  let sinPreguntar = false

  beforeNavigate((nav) => {
    if (sinPreguntar || !sucio || nav.type === 'leave' || !nav.to) return
    nav.cancel()
    pendiente = nav.to.url.pathname + nav.to.url.search
  })

  async function irSinPreguntar(url: string) {
    sinPreguntar = true
    try {
      await goto(url)
    } finally {
      sinPreguntar = false
    }
  }

  function alSalirDeLaPagina(e: BeforeUnloadEvent) {
    if (sucio) e.preventDefault()
  }

  const seleccionar = (fila: number) => fila !== id && void goto(`/manual/editar/${fila}`)

  function alEliminar() {
    detalle = null
    void irSinPreguntar('/manual/editar')
  }

  // ── Crear ──────────────────────────────────────────────────────────────
  let creando = $state<{ tipo: TipoEntrada; titulo: string; padre: number | null } | null>(null)
  let guardandoNueva = $state(false)

  /** Los temas en orden de lectura, con sangría, y la raíz. */
  const opcionesPadre = $derived([
    { id: null as number | null, etiqueta: 'La raíz del manual' },
    ...recorrer(ed.arbol)
      .filter((n) => n.entrada.tipo === 'tema')
      .map((n) => ({ id: n.entrada.id as number | null, etiqueta: `${' '.repeat(n.nivel)}${n.entrada.titulo}` })),
  ])

  /** Dentro del tema elegido; junto al tutorial elegido; o en la raíz. */
  function nueva(tipo: TipoEntrada) {
    const elegida = id !== null ? ed.porId.get(id) : undefined
    creando = { tipo, titulo: '', padre: elegida ? (elegida.tipo === 'tema' ? elegida.id : elegida.padre) : null }
  }

  async function crear(e: SubmitEvent) {
    e.preventDefault()
    const c = creando
    if (!c || !c.titulo.trim()) return
    guardandoNueva = true
    try {
      const r = await ed.crear(c.tipo, c.padre, c.titulo.trim())
      if (!r) return
      creando = null
      await goto(`/manual/editar/${r.id}`)
    } finally {
      guardandoNueva = false
    }
  }
</script>

<svelte:window onbeforeunload={alSalirDeLaPagina} />

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-center gap-2">
    <a href={id === null ? '/manual' : `/manual/${id}`} class="inline-flex h-10 items-center gap-1.5 rounded-md px-2 text-sm text-tinta-2 hover:bg-realce hover:text-tinta"><Icono nombre="arrow-back" tam={18} />Ver el manual</a>
    <Boton icono="perm-media-outline" class="ml-auto" onclick={() => (biblioteca = true)}>Biblioteca</Boton>
  </header>

  {#if ed.error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{ed.error}</p>{/if}

  <div class="grid items-start gap-5 @4xl:grid-cols-[22rem_minmax(0,1fr)]">
    <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-4" aria-label="Índice del manual">
      <header class="flex flex-wrap items-center gap-2">
        <h2 class="flex-1 font-semibold">Índice</h2>
        <Boton tam="sm" icono="create-new-folder-outline" onclick={() => nueva('tema')}>Tema</Boton>
        <Boton tam="sm" variante="principal" icono="note-add-outline" onclick={() => nueva('tutorial')}>Tutorial</Boton>
      </header>
      <p class="text-xs leading-relaxed text-tinta-2">Arrastre por el tirador para ordenar o meter una entrada en un tema; los botones cambian el nivel. Un tutorial no lleva nada dentro.</p>
      {#if ed.cargando && !ed.entradas.length}
        <div class="flex flex-col gap-1.5">{#each [1, 2, 3, 4] as k (k)}<div class="h-[46px] animate-pulse rounded-md bg-realce"></div>{/each}</div>
      {:else}
        <Esquema filas={filasArbol} oncambio={ed.ordenar} esHoja={esTutorial} nombre={(f) => ed.porId.get(f)?.titulo ?? 'la entrada'} vacio="Cree el primer tema o tutorial.">
          {#snippet fila({ id: f })}
            {@const e = ed.porId.get(f)}
            <button type="button" class="flex min-w-0 flex-1 items-center gap-2 self-stretch rounded px-1 text-left {f === id ? 'text-jade' : ''}" aria-current={f === id ? 'true' : undefined} onclick={() => seleccionar(f)}>
              <Icono nombre={iconoDe(e ?? { icono: null, tipo: 'tema' })} tam={18} class="shrink-0 {f === id ? '' : 'text-tinta-2'}" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm {f === id ? 'font-semibold' : 'font-medium'}">{e?.titulo}</span>
                <span class="block truncate text-xs {e?.visible ? 'text-tinta-3' : 'text-ambar'}">{e?.tipo === 'tema' ? 'Tema' : 'Tutorial'}{e?.visible ? '' : ', en borrador'}</span>
              </span>
            </button>
          {/snippet}
        </Esquema>
      {/if}
    </section>

    <section class="min-w-0 rounded-lg border border-linea bg-papel p-4 @2xl:p-5" aria-label="Entrada elegida">
      {#if cargandoEntrada}
        <div class="flex flex-col gap-3"><div class="h-10 w-2/3 animate-pulse rounded-lg bg-realce"></div><div class="h-64 animate-pulse rounded-lg bg-realce"></div></div>
      {:else if errorEntrada}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{errorEntrada}</p>
      {:else if detalle}
        {#key detalle.id}
          <EditorEntrada entrada={detalle} bind:sucio onguardada={(e) => (detalle = e)} oneliminada={alEliminar} />
        {/key}
      {:else}
        <div class="flex flex-col items-center gap-2 py-16 text-center text-sm text-tinta-2">
          <Icono nombre="menu-book-outline" tam={36} class="text-tinta-3" />
          <p>Elija una entrada del índice para editarla, o cree un tema o un tutorial.</p>
        </div>
      {/if}
    </section>
  </div>
</div>

{#if creando}
  <Dialogo titulo={creando.tipo === 'tema' ? 'Nuevo tema' : 'Nuevo tutorial'} ancho="sm" bind:abierto={() => true, (x) => !x && (creando = null)}>
    <form id="nueva-entrada" class="flex flex-col gap-4" onsubmit={crear}>
      <Campo etiqueta="Título" para="nueva-titulo">
        <!-- svelte-ignore a11y_autofocus -->
        <input id="nueva-titulo" class={control} bind:value={creando.titulo} maxlength={120} autofocus />
      </Campo>
      <Campo etiqueta="Dentro de" para="nueva-padre">
        <select id="nueva-padre" class={seleccion} bind:value={creando.padre}>
          {#each opcionesPadre as o (o.id ?? 'raiz')}<option value={o.id}>{o.etiqueta}</option>{/each}
        </select>
      </Campo>
      <p class="text-xs text-tinta-2">Nace en borrador: publíquelo cuando esté listo.</p>
    </form>
    {#snippet pie()}
      <Boton variante="quieto" onclick={() => (creando = null)}>Cancelar</Boton>
      <Boton variante="principal" type="submit" form="nueva-entrada" ocupado={guardandoNueva} disabled={!creando?.titulo.trim()}>Crear</Boton>
    {/snippet}
  </Dialogo>
{/if}

{#if biblioteca}<Biblioteca oncerrar={() => (biblioteca = false)} />{/if}

{#if pendiente}
  {@const destino = pendiente}
  <Confirmar titulo="¿Descartar los cambios?" accion="Descartar" variante="peligro" onaceptar={() => ((pendiente = null), void irSinPreguntar(destino))} oncerrar={() => (pendiente = null)}>
    <p>Esta entrada tiene cambios sin guardar. Si sale ahora, se pierden.</p>
  </Confirmar>
{/if}
