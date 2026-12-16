<script lang="ts">
  /**
   * Escribir en una conversación: el texto crece con lo escrito, las fotos y
   * documentos se suben al elegirlos (también al pegarlos) y los registros del
   * sistema se adjuntan aparte. Encima va la cita del mensaje que se responde o
   * que se edita. Enter envía y Mayús+Enter salta de línea; en pantallas
   * táctiles Enter salta de línea y se envía con el botón.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { extractoMensaje } from '#lib/dominio/chat/modelo.ts'
  import { tipoTarjeta } from '#lib/dominio/chat/tarjetas.ts'
  import type { Archivo, Mensaje, Registro } from '#lib/dominio/chat/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { DropdownMenu } from 'bits-ui'
  import { goto } from '$app/navigation'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { REPORTES_ADJUNTABLES } from '#lib/reporte/adjuntables.ts'
  import AdjuntarRegistros from './AdjuntarRegistros.svelte'
  import { subirArchivo, urlArchivo, type Envio } from './api.ts'
  import { ACEPTA, prepararArchivo } from './archivo.ts'

  const MAX_ARCHIVOS = 10

  interface Subida {
    clave: number
    nombre: string
    progreso: number
    previa: string | null
    archivo: Archivo | null
    error: string | null
  }

  let {
    canal,
    respondiendo = null,
    editando = null,
    oncancelar,
    onenviar,
  }: {
    canal: number
    respondiendo?: Mensaje | null
    editando?: Mensaje | null
    oncancelar: () => void
    onenviar: (envio: Envio) => Promise<boolean>
  } = $props()

  let texto = $state('')
  let subidas = $state<Subida[]>([])
  /** De un mensaje que se edita: sus archivos ya subidos que siguen. */
  let conservados = $state.raw<Archivo[]>([])
  let registros = $state.raw<Registro[]>([])
  let eligiendo = $state(false)
  let enviando = $state(false)
  let caja = $state<HTMLTextAreaElement | null>(null)
  let selector = $state<HTMLInputElement | null>(null)
  let clave = 0

  const subiendo = $derived(subidas.some((s) => !s.archivo && !s.error))
  const vacio = $derived(!texto.trim() && !subidas.some((s) => s.archivo) && !registros.length && !conservados.length)
  const cita = $derived(editando ?? respondiendo)

  // Cambiar de conversación empieza en blanco.
  $effect(() => {
    void canal
    untrack(limpiar)
  })

  // Editar carga el mensaje tal como se envió.
  $effect(() => {
    const m = editando
    untrack(() => {
      if (!m) return
      texto = m.texto
      conservados = m.archivos
      registros = m.adjuntos.filter((a) => a.estado === 'ok').map((a) => ({ tipo: a.tipo, id: a.id, etiqueta: a.datos?.titulo ?? `#${a.id}` }))
      subidas = []
      queueMicrotask(enfocar)
    })
  })

  $effect(() => {
    if (respondiendo) untrack(() => queueMicrotask(enfocar))
  })

  // El alto sigue al texto, hasta unas 8 líneas.
  $effect(() => {
    void texto
    if (!caja) return
    caja.style.height = 'auto'
    caja.style.height = `${Math.min(caja.scrollHeight, 200)}px`
  })

  export function enfocar() {
    caja?.focus()
  }

  /** Archivos soltados sobre la conversación. */
  export function agregarArchivos(lista: File[]) {
    void agregar(lista)
  }

  function limpiar() {
    for (const s of subidas) if (s.previa) URL.revokeObjectURL(s.previa)
    texto = ''
    subidas = []
    conservados = []
    registros = []
  }

  async function agregar(lista: FileList | File[]) {
    const archivos = [...lista]
    const libres = MAX_ARCHIVOS - subidas.length - conservados.length
    if (archivos.length > libres) avisos.aviso(`Puedes enviar hasta ${MAX_ARCHIVOS} archivos por mensaje.`)
    for (const f of archivos.slice(0, Math.max(0, libres))) {
      const s: Subida = { clave: ++clave, nombre: f.name, progreso: 0, previa: f.type.startsWith('image/') ? URL.createObjectURL(f) : null, archivo: null, error: null }
      subidas = [...subidas, s]
      const viva = () => subidas.find((x) => x.clave === s.clave)
      try {
        const { blob, nombre } = await prepararArchivo(f)
        const subido = await subirArchivo(blob, nombre, (p) => {
          const v = viva()
          if (v) v.progreso = p
        })
        const v = viva()
        if (v) v.archivo = subido
      } catch (e) {
        const v = viva()
        if (v) v.error = textoDeError(e)
      }
    }
  }

  function quitar(s: Subida) {
    if (s.previa) URL.revokeObjectURL(s.previa)
    subidas = subidas.filter((x) => x.clave !== s.clave)
  }

  function pegar(e: ClipboardEvent) {
    const archivos = [...(e.clipboardData?.files ?? [])]
    if (!archivos.length) return
    e.preventDefault()
    void agregar(archivos)
  }

  function teclas(e: KeyboardEvent) {
    if (e.key === 'Escape' && cita) {
      e.preventDefault()
      cancelar()
      return
    }
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return
    if (matchMedia('(pointer: coarse)').matches) return
    e.preventDefault()
    void enviar()
  }

  function cancelar() {
    if (editando) limpiar()
    oncancelar()
  }

  async function enviar() {
    if (vacio || subiendo || enviando) return
    enviando = true
    const envio: Envio = {
      texto: texto.trim(),
      adjuntos: registros.map(({ tipo, id }) => ({ tipo, id })),
      archivos: subidas.flatMap((s) => (s.archivo ? [s.archivo.id] : [])),
      ...(editando ? { edita: editando.id, conservar: conservados.map((a) => a.id) } : { respuestaA: respondiendo?.id ?? null }),
    }
    try {
      if (await onenviar(envio)) {
        limpiar()
        queueMicrotask(enfocar)
      }
    } finally {
      enviando = false
    }
  }
</script>

<div class="border-t border-linea bg-papel px-3 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] sm:px-4">
  {#if cita}
    <div class="mb-2 flex items-center gap-2 rounded-md border-l-[3px] border-jade bg-anden py-1.5 pr-1 pl-3 text-sm">
      <Icono nombre={editando ? 'edit' : 'reply'} tam={18} class="text-jade" />
      <span class="min-w-0 flex-1">
        <span class="block text-xs font-semibold text-jade">{editando ? 'Editando tu mensaje' : `Respondes a ${cita.autor?.nombre ?? 'un aviso'}`}</span>
        <span class="block truncate text-tinta-2">{extractoMensaje(cita)}</span>
      </span>
      <button type="button" class="grid size-8 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label={editando ? 'Dejar de editar' : 'Dejar de responder'} onclick={cancelar}>
        <Icono nombre="close" tam={18} />
      </button>
    </div>
  {/if}

  {#if subidas.length || conservados.length || registros.length}
    <div class="mb-2 flex gap-2 overflow-x-auto pb-1">
      {#each conservados as a (a.id)}
        <span class="relative flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-md border border-linea bg-anden">
          {#if a.imagen}<img src={urlArchivo(a)} alt="" class="size-full object-cover" />{:else}<Icono nombre="description-outline" class="text-tinta-2" />{/if}
          <button type="button" class="absolute top-0.5 right-0.5 grid size-5 place-items-center rounded-full bg-asfalto/70 text-anden" aria-label="Quitar {a.nombre}" onclick={() => (conservados = conservados.filter((x) => x.id !== a.id))}>
            <Icono nombre="close" tam={14} />
          </button>
        </span>
      {/each}
      {#each subidas as s (s.clave)}
        <span class="relative flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-md border bg-anden {s.error ? 'border-rojo' : 'border-linea'}" title={s.error ?? s.nombre}>
          {#if s.previa}<img src={s.previa} alt="" class="size-full object-cover {s.archivo ? '' : 'opacity-60'}" />{:else}<Icono nombre={s.error ? 'error-outline' : 'description-outline'} class={s.error ? 'text-rojo' : 'text-tinta-2'} />{/if}
          {#if !s.archivo && !s.error}
            <span class="absolute inset-x-1 bottom-1 h-1 overflow-hidden rounded-full bg-papel/70"><span class="block h-full bg-jade" style:width="{Math.round(s.progreso * 100)}%"></span></span>
          {/if}
          <button type="button" class="absolute top-0.5 right-0.5 grid size-5 place-items-center rounded-full bg-asfalto/70 text-anden" aria-label="Quitar {s.nombre}" onclick={() => quitar(s)}>
            <Icono nombre="close" tam={14} />
          </button>
        </span>
      {/each}
      {#each registros as r (`${r.tipo}:${r.id}`)}
        <span class="flex h-16 max-w-48 flex-none items-center gap-2 rounded-md border border-linea bg-anden px-2.5 text-xs">
          <Icono nombre={tipoTarjeta(r.tipo).icono} tam={18} class="text-tinta-2" />
          <span class="min-w-0 flex-1"><span class="block text-tinta-3">{tipoTarjeta(r.tipo).nombre}</span><span class="block truncate font-medium">{r.etiqueta}</span></span>
          <button type="button" class="grid size-6 flex-none place-items-center rounded-full hover:bg-realce" aria-label="Quitar {r.etiqueta}" onclick={() => (registros = registros.filter((x) => x !== r))}>
            <Icono nombre="close" tam={14} />
          </button>
        </span>
      {/each}
    </div>
  {/if}

  <div class="flex items-end gap-1.5">
    <button type="button" class="grid size-10 flex-none place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Adjuntar fotos o documentos" title="Fotos o documentos" onclick={() => selector?.click()}>
      <Icono nombre="attach-file" />
    </button>
    <button type="button" class="grid size-10 flex-none place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Compartir registros del sistema" title="Registros del sistema" onclick={() => (eligiendo = true)}>
      <Icono nombre="dataset-linked-outline" />
    </button>
    {#if !editando && REPORTES_ADJUNTABLES.some((r) => acceso.puede(r.capacidad))}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger class="grid size-10 flex-none place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Adjuntar un reporte" title="Un reporte"><Icono nombre="summarize-outline" /></DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content side="top" align="start" sideOffset={6} class="z-50 w-64 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
            <p class="px-3 pt-1 pb-1.5 text-xs text-tinta-3">Se genera y vuelves aquí para enviarlo</p>
            {#each REPORTES_ADJUNTABLES.filter((r) => acceso.puede(r.capacidad)) as r (r.ruta)}
              <DropdownMenu.Item class="flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-tinta-2 outline-none data-highlighted:bg-realce data-highlighted:text-tinta" onSelect={() => void goto(`${r.ruta}?chat=${canal}`)}>
                <Icono nombre={r.icono} tam={19} />{r.nombre}
              </DropdownMenu.Item>
            {/each}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    {/if}
    <input bind:this={selector} type="file" multiple accept={ACEPTA} class="hidden" onchange={(e) => (e.currentTarget.files && void agregar(e.currentTarget.files), (e.currentTarget.value = ''))} />
    <label class="sr-only" for="redactor-{canal}">Mensaje</label>
    <textarea
      id="redactor-{canal}"
      bind:this={caja}
      bind:value={texto}
      rows="1"
      placeholder="Escribe un mensaje"
      class="min-h-10 min-w-0 flex-1 resize-none rounded-md border border-linea-2 bg-anden px-3 py-2 text-base leading-6 outline-none placeholder:text-tinta-3 focus:border-jade focus:bg-papel"
      onkeydown={teclas}
      onpaste={pegar}></textarea>
    <button
      type="button"
      class="grid size-10 flex-none place-items-center rounded-md bg-jade text-sobre-jade transition-opacity disabled:opacity-40"
      aria-label={editando ? 'Guardar la edición' : 'Enviar'}
      disabled={vacio || subiendo || enviando}
      onclick={enviar}>
      <Icono nombre={editando ? 'check' : 'send'} />
    </button>
  </div>
</div>

{#if eligiendo}
  <AdjuntarRegistros inicial={registros} oncerrar={() => (eligiendo = false)} onadjuntar={(r) => ((registros = r), (eligiendo = false), enfocar())} />
{/if}
