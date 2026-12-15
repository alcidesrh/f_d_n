<script lang="ts">
  /**
   * Edición de una entrada del manual: título, resumen e ícono; en un
   * tutorial, además, su contenido con la vista previa tal como se leerá.
   * «Guardar» guarda todo junto; «Publicar» (guarda antes lo pendiente) la
   * deja a la vista con los temas que la contienen y, si es un tema, con todo
   * lo que tiene dentro; «Pasar a borrador» la oculta. `sucio` le dice a la
   * página si hay cambios sin guardar.
   */
  import { ancestros, iconoDe, recorrer } from '#lib/dominio/manual/reglas.ts'
  import type { Bloque, EntradaDetalle, Recurso } from '#lib/dominio/manual/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import ElegirIcono from '#lib/ui/ElegirIcono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import Bloques from './Bloques.svelte'
  import { editorManual as ed } from './editor.svelte.ts'
  import EditorBloques from './EditorBloques.svelte'

  let { entrada, sucio = $bindable(false), onguardada, oneliminada }: {
    entrada: EntradaDetalle
    sucio?: boolean
    onguardada: (e: EntradaDetalle) => void
    oneliminada: () => void
  } = $props()

  interface Borrador {
    titulo: string
    icono: string | null
    resumen: string
    visible: boolean
    bloques: Bloque[]
    recursos: Record<string, Recurso>
  }
  const desde = (e: EntradaDetalle): Borrador => ({ titulo: e.titulo, icono: e.icono, resumen: e.resumen ?? '', visible: e.visible, bloques: e.bloques, recursos: e.recursos })
  /** Lo que se edita en el formulario (publicar va aparte). */
  const comparable = (b: Borrador) => JSON.stringify([b.titulo.trim(), b.icono, b.resumen.trim(), b.bloques])

  // La página monta uno nuevo por entrada (`{#key}`): el borrador nace de la que llega.
  // svelte-ignore state_referenced_locally
  let b = $state<Borrador>(desde(entrada))
  // svelte-ignore state_referenced_locally
  let original = $state(comparable(desde(entrada)))
  const cambiado = $derived(comparable(b) !== original)
  $effect(() => {
    sucio = cambiado
  })

  let vista = $state<'editar' | 'previa'>('editar')
  let guardando = $state(false)
  let publicando = $state(false)
  let borrar = $state(false)

  /** Publicada, pero con un tema que la contiene en borrador: no se ve. */
  const ocultoPor = $derived(b.visible ? (ancestros(ed.entradas, entrada.id).find((e) => !e.visible) ?? null) : null)
  const dentro = $derived.by(() => {
    const nodo = recorrer(ed.arbol).find((n) => n.entrada.id === entrada.id)
    return nodo ? recorrer(nodo.hijos).length : 0
  })
  const FECHA = new Intl.DateTimeFormat('es-GT', { dateStyle: 'long', timeStyle: 'short', timeZone: 'America/Guatemala' })

  function aplicar(e: EntradaDetalle) {
    b = desde(e)
    original = comparable(desde(e))
    onguardada(e)
  }

  /** `true` si se guardó (un error ya se avisó). */
  async function guardar(avisar = true): Promise<boolean> {
    if (!b.titulo.trim()) {
      avisos.error('El título no puede quedar vacío.')
      return false
    }
    guardando = true
    try {
      const r = await ed.guardar(entrada.id, {
        titulo: b.titulo,
        icono: b.icono,
        resumen: b.resumen.trim() || null,
        ...(entrada.tipo === 'tutorial' ? { bloques: b.bloques } : {}),
      })
      if (!r) return false
      aplicar(r)
      if (avisar) avisos.exito('Entrada guardada.')
      return true
    } finally {
      guardando = false
    }
  }

  /** Publicar o pasar a borrador; lo que no se guardó se guarda antes. */
  async function publicar(visible: boolean) {
    publicando = true
    try {
      if (cambiado && !(await guardar(false))) return
      const r = await ed.publicar(entrada.id, visible)
      if (!r) return
      aplicar(r.entrada)
      const otras = r.publicadas - 1
      avisos.exito(
        !visible
          ? 'Pasó a borrador: ya no la ven quienes leen el manual.'
          : otras > 0
            ? `Publicada, junto con ${otras === 1 ? 'otra entrada' : `otras ${otras} entradas`} (lo que contiene o los temas que la contienen).`
            : 'Publicada.',
      )
    } finally {
      publicando = false
    }
  }

  async function eliminar() {
    guardando = true
    try {
      if (await ed.eliminar(entrada.id)) {
        borrar = false
        oneliminada()
      }
    } finally {
      guardando = false
    }
  }

  const nombreTipo = $derived(entrada.tipo === 'tema' ? 'tema' : 'tutorial')
</script>

<div class="@container flex flex-col gap-5">
  <header class="flex flex-wrap items-center gap-x-2 gap-y-3">
    <span class="flex min-w-0 grow basis-full items-center gap-2.5 @2xl:basis-0">
      <span class="grid size-10 shrink-0 place-items-center rounded-md bg-jade-suave text-jade"><Icono nombre={iconoDe({ icono: b.icono, tipo: entrada.tipo })} /></span>
      <span class="min-w-0 truncate text-lg font-semibold">{b.titulo || 'Sin título'}</span>
      <Pastilla etiqueta={entrada.tipo === 'tema' ? 'Tema' : 'Tutorial'} class="shrink-0" />
      <Pastilla etiqueta={b.visible ? 'Publicado' : 'Borrador'} severidad={b.visible ? 'success' : 'warn'} class="shrink-0" />
    </span>
    <span class="ml-auto flex flex-wrap items-center gap-2">
      <a href="/manual/{entrada.id}" target="_blank" rel="noopener" class="inline-flex h-10 items-center gap-1.5 rounded-md px-3 text-sm text-tinta-2 hover:bg-realce hover:text-tinta"><Icono nombre="visibility-outline" tam={18} />Ver</a>
      <Boton variante="quieto" icono="delete-outline" onclick={() => (borrar = true)}>Eliminar</Boton>
      <Boton variante={b.visible ? 'principal' : 'normal'} icono="save-outline" ocupado={guardando} disabled={!cambiado} onclick={() => guardar()}>Guardar</Boton>
      {#if !b.visible}<Boton variante="principal" icono="publish" ocupado={publicando} onclick={() => publicar(true)}>Publicar</Boton>{/if}
    </span>
  </header>

  <div class="grid gap-4 @2xl:grid-cols-2">
    <Campo etiqueta="Título" para="manual-titulo">
      <input id="manual-titulo" class={control} bind:value={b.titulo} maxlength={120} />
    </Campo>
    <Campo etiqueta="Resumen" para="manual-resumen" ayuda="Qué se aprende aquí, en una o dos líneas: se ve en el índice." class="@2xl:row-span-2">
      <textarea id="manual-resumen" class="{control} h-auto min-h-[4.5rem] py-2 [field-sizing:content]" bind:value={b.resumen} rows={2} maxlength={300}></textarea>
    </Campo>
    <Campo etiqueta="Ícono" para="manual-icono" ayuda="Si queda vacío, se usa el del tipo.">
      <ElegirIcono id="manual-icono" valor={b.icono} oncambio={(v) => (b.icono = v)} />
    </Campo>
  </div>

  <div class="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-md px-3 py-2.5 text-sm {b.visible && !ocultoPor ? 'bg-jade-suave' : 'bg-ambar-suave'}">
    {#if !b.visible}
      <span class="flex-1"><strong class="font-semibold">Borrador.</strong> Solo lo ven quienes editan el manual. {entrada.tipo === 'tema' ? '«Publicar» lo muestra a todos con todo lo que tiene dentro.' : '«Publicar» lo muestra a todos, y publica los temas que lo contienen.'}</span>
    {:else}
      {#if ocultoPor}
        <span class="flex-1"><strong class="font-semibold">Publicado, pero no se ve:</strong> «{ocultoPor.titulo}», que lo contiene, está en borrador.</span>
      {:else}
        <span class="flex-1"><strong class="font-semibold">Publicado.</strong> Lo ve todo el que entra al manual.</span>
      {/if}
      <Boton tam="sm" variante="quieto" ocupado={publicando} onclick={() => publicar(false)}>Pasar a borrador</Boton>
    {/if}
  </div>

  {#if entrada.tipo === 'tutorial'}
    <div class="flex items-center justify-between gap-2 border-t border-linea pt-4">
      <h2 class="font-semibold">Contenido</h2>
      <Segmentado opciones={[{ id: 'editar', nombre: 'Editar' }, { id: 'previa', nombre: 'Vista previa' }] as const} valor={vista} onelegir={(v) => (vista = v)} etiqueta="Vista" />
    </div>
    {#if vista === 'editar'}
      <EditorBloques bloques={b.bloques} recursos={b.recursos} oncambio={(bl, rs) => ((b.bloques = bl), (b.recursos = rs))} />
    {:else if b.bloques.length}
      <div class="max-w-[72ch] rounded-lg border border-linea bg-papel p-5"><Bloques bloques={b.bloques} recursos={b.recursos} /></div>
    {:else}
      <p class="rounded-lg border border-dashed border-linea-2 p-6 text-center text-sm text-tinta-2">Sin contenido todavía.</p>
    {/if}
  {:else}
    <p class="text-sm text-tinta-2">Un tema agrupa subtemas y tutoriales. Para llenarlo, elíjalo en el índice y cree un tema o un tutorial, o arrastre dentro las entradas que ya existen.</p>
  {/if}

  <p class="text-xs text-tinta-3">Actualizado el {FECHA.format(new Date(entrada.actualizadoEn))}{#if entrada.actualizadoPor}&nbsp;por {entrada.actualizadoPor}{/if}.</p>
</div>

{#if borrar}
  <Confirmar titulo="¿Eliminar este {nombreTipo}?" accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={eliminar} oncerrar={() => (borrar = false)}>
    <p>
      Se elimina <strong class="text-tinta">{entrada.titulo}</strong>{#if dentro}&nbsp;y {dentro === 1 ? 'la entrada' : `las ${dentro} entradas`} que tiene dentro{/if}. No se puede deshacer. Los archivos quedan en la biblioteca.
    </p>
  </Confirmar>
{/if}
