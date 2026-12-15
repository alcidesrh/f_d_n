<script lang="ts">
  /**
   * Un correo abierto. El HTML va en un `<iframe sandbox>` sin scripts (el
   * documento lleva su propia CSP: nada de fuera salvo, si se pide, las
   * imágenes) y crece con su contenido. Lo que llegó sin HTML se muestra como
   * texto, con la cita atenuada. Abrirlo lo marca leído.
   */
  import { tick } from 'svelte'
  import { config } from '#lib/api/config.ts'
  import { textoDeError } from '#lib/api/http.ts'
  import Avatar from '#lib/chat/Avatar.svelte'
  import { corto, documentoAislado, etiqueta, fechaCompleta, numeroDe, tamano, tieneImagenesRemotas } from '#lib/dominio/correo/modelo.ts'
  import type { Accion, Correo, Direccion, ModoRespuesta } from '#lib/dominio/correo/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { fetchCorreo, htmlConBase, reintentar as reintentarEnvio, urlAdjunto } from './api.ts'
  import { correo as buzon } from './estado.svelte.ts'

  let {
    id,
    onvolver,
    onresponder,
    oneditar,
    onfuera,
  }: { id: number; onvolver: () => void; onresponder: (c: Correo, modo: ModoRespuesta) => void; oneditar: (id: number) => void; onfuera: () => void } = $props()

  let c = $state<Correo | null>(null)
  let error = $state('')
  let detalles = $state(false)
  let imagenes = $state(false)
  let reintentando = $state(false)
  let marco = $state<HTMLIFrameElement | null>(null)

  const remotas = $derived(!!c?.html && tieneImagenesRemotas(c.html))
  const base = new URL(config.restUrl).origin
  const documento = $derived(c?.html ? documentoAislado(htmlConBase(c.html), imagenes, base) : '')
  const varios = $derived(!!c && c.para.length + c.cc.length > 1)
  const resumenPara = $derived.by(() => {
    if (!c) return ''
    const mia = buzon.estado?.direccion
    const nombres = [...c.para, ...c.cc].map((d) => (d.direccion === mia ? 'mí' : corto(d)))
    return nombres.length > 3 ? `${nombres.slice(0, 3).join(', ')} y ${nombres.length - 3} más` : nombres.join(', ') || '(sin destinatarios)'
  })
  const bloques = $derived((c?.texto ?? '').replace(/\r\n/g, '\n').split('\n').map((l) => ({ texto: l, cita: l.startsWith('>') })))

  $effect(() => {
    const pedido = id
    fetchCorreo(pedido, true)
      .then((r) => {
        if (pedido !== id) return
        if (r.carpeta === 'borradores') return oneditar(pedido)
        c = r
        buzon.marcarLeidoLocal(pedido)
      })
      .catch((e) => (error = textoDeError(e) || 'No se pudo abrir el correo.'))
  })

  /** El iframe crece con su contenido (mismo origen, sin scripts: se puede medir desde aquí). */
  let observador: ResizeObserver | null = null
  function ajustar() {
    const doc = marco?.contentDocument
    if (!doc?.body || !marco) return
    const el = marco
    const medir = () => (el.style.height = `${Math.max(doc.documentElement.scrollHeight, 60)}px`)
    medir()
    observador?.disconnect()
    observador = new ResizeObserver(medir)
    observador.observe(doc.body)
    doc.querySelectorAll('img').forEach((img) => img.addEventListener('load', medir, { once: true }))
  }
  $effect(() => () => observador?.disconnect())
  $effect(() => {
    void imagenes
    void tick().then(ajustar)
  })

  async function hacer(a: Accion, sale = false) {
    if (!c) return
    try {
      await buzon.aplicar([c.id], a)
      if (sale) {
        avisos.info(a === 'papelera' ? 'Enviado a la papelera.' : a === 'restaurar' ? 'Restaurado.' : 'Eliminado.')
        onfuera()
      } else if (a === 'destacar' || a === 'quitarDestacado') c = { ...c, destacado: a === 'destacar' }
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }

  async function noLeido() {
    await hacer('noLeido')
    void buzon.refrescarEstado(true)
    onfuera()
  }

  async function reintentar() {
    if (!c) return
    reintentando = true
    try {
      c = await reintentarEnvio(c.id)
      avisos.info('Se vuelve a intentar la entrega.')
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      reintentando = false
    }
  }

  const formato = (d: Direccion) => (d.nombre ? `${d.nombre} <${d.direccion}>` : d.direccion)
  const abreEnLinea = (tipo: string) => tipo.startsWith('image/') || tipo === 'application/pdf'
  function iconoDe(tipo: string): string {
    if (tipo === 'application/pdf') return 'picture-as-pdf-outline'
    if (tipo.includes('sheet') || tipo.includes('excel') || tipo === 'text/csv') return 'table-chart-outline'
    if (tipo.includes('word') || tipo.startsWith('text/')) return 'description-outline'
    if (tipo.includes('zip') || tipo.includes('compressed')) return 'folder-zip-outline'
    return 'draft-outline'
  }
  const boton = 'grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta'
</script>

<article class="flex h-full min-h-0 flex-col bg-papel">
  <header class="flex h-14 flex-none items-center gap-1 border-b border-linea px-2">
    <button type="button" class="{boton} @3xl/correo:hidden" aria-label="Volver a la lista" onclick={onvolver}><Icono nombre="arrow-back" /></button>
    {#if c}
      <span class="flex-1"></span>
      {#if c.carpeta !== 'papelera'}
        <button type="button" class={boton} aria-label="Responder" title="Responder" onclick={() => onresponder(c!, 'responder')}><Icono nombre="reply" /></button>
        {#if varios}<button type="button" class={boton} aria-label="Responder a todos" title="Responder a todos" onclick={() => onresponder(c!, 'responderTodos')}><Icono nombre="reply-all" /></button>{/if}
        <button type="button" class={boton} aria-label="Reenviar" title="Reenviar" onclick={() => onresponder(c!, 'reenviar')}><Icono nombre="forward" /></button>
        <span class="mx-1 h-5 w-px bg-linea"></span>
        <button type="button" class="{boton} {c.destacado ? 'text-ambar' : ''}" aria-label={c.destacado ? 'Quitar de destacados' : 'Destacar'} title={c.destacado ? 'Quitar de destacados' : 'Destacar'} aria-pressed={c.destacado}
          onclick={() => hacer(c!.destacado ? 'quitarDestacado' : 'destacar')}><Icono nombre={c.destacado ? 'star' : 'star-outline'} /></button>
        {#if c.carpeta === 'entrada'}<button type="button" class={boton} aria-label="Marcar como no leído" title="Marcar como no leído" onclick={noLeido}><Icono nombre="mark-email-unread-outline" /></button>{/if}
        <button type="button" class={boton} aria-label="A la papelera" title="A la papelera" onclick={() => hacer('papelera', true)}><Icono nombre="delete-outline" /></button>
      {:else}
        <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm hover:bg-realce" onclick={() => hacer('restaurar', true)}><Icono nombre="restore-from-trash-outline" tam={19} />Restaurar</button>
        <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm text-rojo hover:bg-rojo-suave" onclick={() => hacer('eliminar', true)}><Icono nombre="delete-forever-outline" tam={19} />Eliminar para siempre</button>
      {/if}
    {/if}
  </header>

  <div class="min-h-0 flex-1 overflow-y-auto">
    <div class="mx-auto flex max-w-3xl flex-col gap-4 px-4 py-5 @3xl/correo:px-8">
      {#if error}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
      {:else if !c}
        <div class="flex flex-col gap-4" aria-hidden="true">
          <span class="h-7 w-3/4 animate-pulse rounded bg-realce"></span>
          <span class="flex gap-3"><span class="size-10 animate-pulse rounded-full bg-realce"></span><span class="flex flex-1 flex-col gap-2"><span class="h-3 w-2/5 animate-pulse rounded bg-realce"></span><span class="h-3 w-1/4 animate-pulse rounded bg-realce"></span></span></span>
          <span class="h-32 animate-pulse rounded-lg bg-realce"></span>
        </div>
      {:else}
        <h2 class="text-xl leading-snug font-semibold text-balance">
          {c.asunto || '(sin asunto)'}
          {#if c.externo}<span class="ml-1 rounded bg-ambar-suave px-1.5 py-0.5 align-middle text-xs font-normal text-ambar">{c.carpeta === 'enviados' ? 'Va fuera' : 'Externo'}</span>{/if}
        </h2>

        {#if c.envio === 'fallido'}
          <div class="flex items-start gap-2 rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">
            <Icono nombre="error-outline" tam={19} class="mt-px flex-none" />
            <span class="flex-1">No se pudo entregar a los destinatarios de fuera{c.errorEnvio ? `: ${c.errorEnvio}` : '.'}</span>
            <button type="button" class="font-semibold hover:underline disabled:opacity-60" disabled={reintentando} onclick={reintentar}>Reintentar</button>
          </div>
        {:else if c.envio === 'pendiente'}
          <p class="flex items-center gap-2 rounded-md bg-anden p-3 text-sm text-tinta-2"><Icono nombre="schedule-send-outline" tam={19} />Saliendo hacia los destinatarios de fuera…</p>
        {/if}

        <div class="flex items-start gap-3">
          <Avatar id={numeroDe(c.de.direccion)} nombre={etiqueta(c.de)} />
          <div class="min-w-0 flex-1">
            <p class="flex flex-wrap items-baseline gap-x-2">
              <span class="font-semibold">{etiqueta(c.de)}</span>
              {#if c.de.nombre}<span class="truncate text-xs text-tinta-3">{c.de.direccion}</span>{/if}
              <span class="ml-auto text-xs text-tinta-3 tabular-nums">{fechaCompleta(c.fecha)}</span>
            </p>
            <button type="button" class="inline-flex max-w-full items-center gap-0.5 text-xs text-tinta-2 hover:text-tinta" aria-expanded={detalles} onclick={() => (detalles = !detalles)}>
              <span class="truncate">para {resumenPara}</span><Icono nombre={detalles ? 'arrow-drop-up' : 'arrow-drop-down'} tam={18} />
            </button>
            {#if detalles}
              <dl class="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 rounded-md bg-anden p-3 text-xs">
                <dt class="text-tinta-3">De</dt><dd class="break-words">{formato(c.de)}</dd>
                {#if c.responderA && c.responderA !== c.de.direccion}<dt class="text-tinta-3">Responder a</dt><dd class="break-words">{c.responderA}</dd>{/if}
                {#if c.para.length}<dt class="text-tinta-3">Para</dt><dd class="break-words">{c.para.map(formato).join(', ')}</dd>{/if}
                {#if c.cc.length}<dt class="text-tinta-3">Cc</dt><dd class="break-words">{c.cc.map(formato).join(', ')}</dd>{/if}
                {#if c.cco.length}<dt class="text-tinta-3">Cco</dt><dd class="break-words">{c.cco.map(formato).join(', ')}</dd>{/if}
                <dt class="text-tinta-3">Fecha</dt><dd>{fechaCompleta(c.fecha)}</dd>
              </dl>
            {/if}
          </div>
        </div>

        {#if c.html && remotas && !imagenes}
          <p class="flex items-center gap-2 rounded-md bg-anden p-3 text-sm text-tinta-2">
            <Icono nombre="hide-image-outline" tam={19} class="flex-none" />
            <span class="flex-1">Las imágenes de fuera están ocultas: pueden avisarle al remitente que abriste el correo.</span>
            <button type="button" class="font-semibold text-jade hover:underline" onclick={() => (imagenes = true)}>Mostrar imágenes</button>
          </p>
        {/if}

        {#if c.html}
          <iframe bind:this={marco} class="block w-full rounded-md border border-linea bg-white" style="height: 120px" srcdoc={documento} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" referrerpolicy="no-referrer" title="Contenido del correo" onload={ajustar}></iframe>
        {:else}
          <div class="text-[0.95rem] leading-relaxed break-words whitespace-pre-wrap">{#each bloques as b, i (i)}<span class={b.cita ? 'text-tinta-3' : ''}>{b.texto}</span>{'\n'}{/each}</div>
        {/if}

        {#if c.adjuntos.length}
          <section aria-label="Adjuntos" class="flex flex-col gap-2 border-t border-linea pt-4">
            <h3 class="text-sm font-semibold">{c.adjuntos.length === 1 ? '1 adjunto' : `${c.adjuntos.length} adjuntos`}</h3>
            <ul class="grid grid-cols-1 gap-2 @xl/correo:grid-cols-2">
              {#each c.adjuntos as a (a.id)}
                <li class="flex items-center gap-1 rounded-lg border border-linea bg-papel p-1.5">
                  <a class="flex min-w-0 flex-1 items-center gap-3 rounded-md p-1 hover:bg-realce" href={urlAdjunto(a, !abreEnLinea(a.tipo))} target="_blank" rel="noopener" title={a.nombre}>
                    {#if a.imagen}<img src={urlAdjunto(a)} alt="" loading="lazy" class="size-10 flex-none rounded object-cover" />
                    {:else}<span class="grid size-10 flex-none place-items-center rounded bg-realce text-tinta-2"><Icono nombre={iconoDe(a.tipo)} /></span>{/if}
                    <span class="min-w-0"><span class="block truncate text-sm">{a.nombre}</span><span class="block text-xs text-tinta-3">{tamano(a.tamano)}</span></span>
                  </a>
                  <a class={boton} href={urlAdjunto(a, true)} aria-label="Descargar {a.nombre}" title="Descargar"><Icono nombre="download" tam={20} /></a>
                </li>
              {/each}
            </ul>
          </section>
        {/if}

        {#if c.carpeta !== 'papelera'}
          <div class="flex flex-wrap gap-2 pt-2">
            <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-linea-2 px-4 text-sm hover:bg-realce" onclick={() => onresponder(c!, 'responder')}><Icono nombre="reply" tam={18} />Responder</button>
            {#if varios}<button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-linea-2 px-4 text-sm hover:bg-realce" onclick={() => onresponder(c!, 'responderTodos')}><Icono nombre="reply-all" tam={18} />Responder a todos</button>{/if}
            <button type="button" class="inline-flex h-9 items-center gap-1.5 rounded-full border border-linea-2 px-4 text-sm hover:bg-realce" onclick={() => onresponder(c!, 'reenviar')}><Icono nombre="forward" tam={18} />Reenviar</button>
          </div>
        {/if}
      {/if}
    </div>
  </div>
</article>
