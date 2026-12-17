<script lang="ts">
  /**
   * Una conversación: cabecera con quién es y si está en línea, los mensajes
   * por día y por racha de autor, y el redactor. Al subir hasta arriba trae
   * los anteriores sin mover lo que se está leyendo; lo nuevo baja solo si ya
   * se estaba al final. Se pueden soltar archivos encima.
   */
  import { DropdownMenu } from 'bits-ui'
  import { tick, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { accionesMensaje, avisoEliminar, subtituloCanal, type AccionMensaje } from '#lib/dominio/chat/acciones.ts'
  import { agrupar, extractoMensaje, horaCorta, segmentos, vistoPor } from '#lib/dominio/chat/modelo.ts'
  import type { Archivo, Mensaje } from '#lib/dominio/chat/tipos.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import type { Envio } from './api.ts'
  import Archivos from './Archivos.svelte'
  import Avatar from './Avatar.svelte'
  import Destinos from './Destinos.svelte'
  import { chat } from './estado.svelte.ts'
  import Redactor from './Redactor.svelte'
  import Registros from './Registros.svelte'
  import VisorFotos from './VisorFotos.svelte'

  let { canalId, onvolver, onabrir, oninfo }: { canalId: number; onvolver?: () => void; onabrir: (id: number) => void; oninfo: () => void } = $props()

  const canal = $derived(chat.canal(canalId))
  const lista = $derived(chat.mensajes[canalId] ?? [])
  const yo = $derived(chat.yo?.id ?? null)
  const bloques = $derived(agrupar(lista, yo))
  const esSistema = $derived(canal?.tipo === 'sistema')
  const esGrupo = $derived(canal?.tipo === 'grupo')
  /** Mi último mensaje: el único que muestra el «visto». */
  const ultimoMio = $derived([...lista].reverse().find((m) => m.autor?.id === yo && !m.eliminado)?.id ?? null)

  let lienzo = $state<HTMLElement | null>(null)
  let redactor = $state<ReturnType<typeof Redactor> | null>(null)
  let cargando = $state(true)
  let error = $state('')
  let trayendo = $state(false)
  let respondiendo = $state<Mensaje | null>(null)
  let editando = $state<Mensaje | null>(null)
  let reenviando = $state<Mensaje | null>(null)
  let eliminando = $state<Mensaje | null>(null)
  let borrando = $state(false)
  let resaltado = $state<number | null>(null)
  let visor = $state<{ fotos: Archivo[]; inicio: number } | null>(null)
  let arrastrando = $state(false)

  const cercaDelFinal = () => !lienzo || lienzo.scrollHeight - lienzo.scrollTop - lienzo.clientHeight < 120

  async function bajar(suave = false) {
    await tick()
    lienzo?.scrollTo({ top: lienzo.scrollHeight, behavior: suave ? 'smooth' : 'auto' })
  }

  // Abrir (o cambiar de) conversación.
  $effect(() => {
    const id = canalId
    untrack(async () => {
      cargando = true
      error = ''
      respondiendo = editando = null
      try {
        await chat.abrir(id)
        if (id !== canalId) return
        cargando = false
        await bajar()
      } catch (e) {
        error = textoDeError(e)
        cargando = false
      }
    })
    return () => chat.cerrar(id)
  })

  // Lo nuevo baja solo si ya se estaba al final (o si lo escribí yo).
  let previo = { canal: 0, cantidad: 0, ultimo: 0 }
  $effect.pre(() => {
    const n = lista.length
    const ultimo = lista[n - 1]?.id ?? 0
    untrack(() => {
      const mismo = previo.canal === canalId
      const nuevo = mismo && ultimo > previo.ultimo
      const mio = lista[n - 1]?.autor?.id === yo
      if (nuevo && (cercaDelFinal() || mio)) void bajar(true)
      previo = { canal: canalId, cantidad: n, ultimo }
    })
  })

  async function alDesplazar() {
    if (!lienzo || trayendo || cargando || chat.completos[canalId] || lienzo.scrollTop > 80) return
    trayendo = true
    const alto = lienzo.scrollHeight
    try {
      await chat.cargarAnteriores(canalId)
      await tick()
      lienzo.scrollTop += lienzo.scrollHeight - alto
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      trayendo = false
    }
  }

  function irA(id: number) {
    const el = document.getElementById(`m-${id}`)
    if (!el || !lienzo) {
      avisos.info('El mensaje citado está más arriba: sube para cargarlo.')
      return
    }
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    resaltado = id
    setTimeout(() => resaltado === id && (resaltado = null), 1600)
  }

  async function actuar(accion: AccionMensaje, m: Mensaje) {
    switch (accion) {
      case 'responder':
        editando = null
        respondiendo = m
        break
      case 'editar':
        respondiendo = null
        editando = m
        break
      case 'reenviar':
        reenviando = m
        break
      case 'eliminar':
        eliminando = m
        break
      case 'citado':
        if (m.respuesta) irA(m.respuesta.id)
        break
      case 'copiar':
        try {
          await navigator.clipboard.writeText(m.texto)
          avisos.exito('Texto copiado.')
        } catch {
          avisos.error('No se pudo copiar el texto.')
        }
        break
      case 'privado':
        if (!m.autor) return
        try {
          const [directo] = await chat.reenviar(m.id, { usuarios: [m.autor.id], canales: [] })
          if (directo !== undefined) onabrir(directo)
        } catch (e) {
          avisos.error(textoDeError(e))
        }
        break
    }
  }

  async function enviar(envio: Envio) {
    try {
      await chat.enviar(canalId, envio)
      respondiendo = editando = null
      void bajar(true)
      return true
    } catch (e) {
      avisos.error(textoDeError(e))
      return false
    }
  }

  async function eliminar() {
    const m = eliminando
    if (!m) return
    borrando = true
    try {
      await chat.eliminar(m)
      if (editando?.id === m.id) editando = null
      if (respondiendo?.id === m.id) respondiendo = null
      eliminando = null
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      borrando = false
    }
  }

  const llevaArchivos = (e: DragEvent) => !!canal?.puedeEscribir && [...(e.dataTransfer?.types ?? [])].includes('Files')
  function soltar(e: DragEvent) {
    arrastrando = false
    if (!llevaArchivos(e)) return
    e.preventDefault()
    redactor?.agregarArchivos([...(e.dataTransfer?.files ?? [])])
  }

  function visto(m: Mensaje) {
    if (!canal || m.id !== ultimoMio || esSistema) return null
    const v = vistoPor(canal, m.id)
    if (canal.tipo === 'directo') return v.todos ? 'Visto' : null
    return v.todos ? 'Visto por todos' : v.quienes.length ? `Visto por ${v.quienes.length}` : null
  }
</script>

<section
  class="relative flex h-full min-h-0 flex-col bg-anden"
  aria-label={canal?.nombre ?? 'Conversación'}
  ondragenter={(e) => llevaArchivos(e) && (arrastrando = true)}
  ondragover={(e) => llevaArchivos(e) && e.preventDefault()}
  ondragleave={(e) => !(e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) && (arrastrando = false)}
  ondrop={soltar}>
  <header class="flex h-14 flex-none items-center gap-2 border-b border-linea bg-papel px-2 sm:px-3">
    {#if onvolver}
      <button class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce @3xl/chat:hidden" aria-label="Volver a la bandeja" onclick={onvolver}><Icono nombre="arrow-back" /></button>
    {/if}
    {#if canal}
      <button class="flex min-w-0 flex-1 items-center gap-3 rounded-md py-1 pr-2 pl-1 text-left hover:bg-realce" onclick={oninfo} aria-label="Ver detalles de {canal.nombre}">
        <Avatar id={canal.id} nombre={canal.nombre} grupo={esGrupo} sistema={esSistema} foto={canal.foto ?? canal.contacto?.foto} enLinea={canal.contacto ? chat.estaEnLinea(canal.contacto.id) : null} />
        <span class="min-w-0">
          <span class="block truncate font-semibold">{canal.nombre}</span>
          <span class="block truncate text-xs text-tinta-3">{subtituloCanal(canal, chat.estaEnLinea)}</span>
        </span>
      </button>
    {/if}
  </header>

  <div bind:this={lienzo} class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-6" onscroll={alDesplazar}>
    {#if error}
      <p class="mx-auto mt-8 max-w-sm rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
    {:else if cargando && !lista.length}
      <div class="mx-auto flex max-w-2xl flex-col gap-3 pt-4" aria-hidden="true">
        {#each [60, 40, 70, 35] as w, i (i)}<div class="h-10 animate-pulse rounded-lg bg-linea {i % 2 ? 'ml-auto' : ''}" style:width="{w}%"></div>{/each}
      </div>
    {:else if !lista.length}
      <div class="mx-auto mt-16 max-w-xs text-center text-sm text-tinta-3">
        <Icono nombre={esSistema ? 'notifications-none' : 'forum-outline'} tam={36} class="mb-2 text-linea-2" />
        <p>{esSistema ? 'Aquí llegan los avisos automáticos: salidas iniciadas, autorizaciones y otros.' : 'Todavía no hay mensajes. Escribe el primero.'}</p>
      </div>
    {:else}
      <div class="mx-auto flex max-w-3xl flex-col">
        {#if trayendo}<p class="py-2 text-center text-xs text-tinta-3">Cargando anteriores…</p>{:else if chat.completos[canalId]}<p class="py-2 text-center text-xs text-tinta-3">Inicio de la conversación</p>{/if}
        {#each bloques as b (b.dia)}
          <div class="sticky top-0 z-10 flex justify-center py-2">
            <span class="rounded-full border border-linea bg-papel/95 px-3 py-0.5 text-xs font-medium text-tinta-2 backdrop-blur">{b.etiqueta}</span>
          </div>
          {#each b.rachas as r, ri (ri)}
            <div class="flex gap-2 py-1 {r.mio ? 'flex-row-reverse' : ''}">
              {#if esGrupo && !r.mio}
                <div class="flex w-8 flex-none flex-col justify-end">
                  {#if r.autor}<Avatar id={r.autor.id} nombre={r.autor.nombre} foto={r.autor.foto} tam="sm" />{/if}
                </div>
              {/if}
              <div class="flex min-w-0 max-w-[min(34rem,85%)] flex-col gap-0.5 {r.mio ? 'items-end' : 'items-start'}">
                {#if esGrupo && !r.mio && r.autor}
                  <p class="px-1 text-xs font-semibold text-tinta-2">{r.autor.nombre}{#if r.via}<span class="font-normal text-tinta-3">, por {r.via.nombre}</span>{/if}</p>
                {/if}
                {#each r.mensajes as m (m.id)}
                  {@const opciones = accionesMensaje(m, canal, yo, acceso.datos?.sistema ?? false)}
                  {@const v = visto(m)}
                  <div id="m-{m.id}" class="group relative flex max-w-full items-center gap-1 {r.mio ? 'flex-row-reverse' : ''}">
                    <div
                      class="flex min-w-0 flex-col gap-1.5 rounded-lg px-3 py-2 text-[0.9375rem] leading-snug transition-shadow
                        {m.eliminado ? 'border border-dashed border-linea-2 bg-transparent text-tinta-3 italic' : r.mio ? 'bg-jade-suave text-tinta' : 'border border-linea bg-papel text-tinta'}
                        {resaltado === m.id ? 'ring-2 ring-jade' : ''}">
                      {#if m.eliminado}
                        <span class="flex items-center gap-1.5 text-sm"><Icono nombre="block" tam={16} />Se eliminó este mensaje</span>
                      {:else}
                        {#if m.reenviado}<span class="flex items-center gap-1 text-xs text-tinta-3"><Icono nombre="forward" tam={14} />Reenviado</span>{/if}
                        {#if m.respuesta && !m.editado}
                          <button type="button" class="block max-w-full rounded-md border-l-[3px] border-jade bg-anden/70 px-2.5 py-1 text-left text-sm hover:bg-anden" onclick={() => irA(m.respuesta!.id)}>
                            <span class="block text-xs font-semibold text-jade">{m.respuesta.autor}</span>
                            <span class="block truncate text-tinta-2">{m.respuesta.extracto}</span>
                          </button>
                        {/if}
                        {#if m.archivos.length}<Archivos archivos={m.archivos} mio={r.mio} onver={(fotos, inicio) => (visor = { fotos, inicio })} />{/if}
                        {#if m.adjuntos.length}<Registros adjuntos={m.adjuntos} />{/if}
                        {#if m.texto}
                          <p class="break-words whitespace-pre-wrap">
                            {#each segmentos(m.texto) as s, si (si)}{#if 'url' in s}<a href={s.url} target="_blank" rel="noopener noreferrer" class="text-jade underline decoration-jade/40 underline-offset-2 hover:decoration-jade">{s.url}</a>{:else}{s.texto}{/if}{/each}
                          </p>
                        {/if}
                      {/if}
                      <span class="flex items-center justify-end gap-1.5 self-end text-[0.7rem] leading-none text-tinta-3 tabular-nums">
                        {#if m.editado && !m.eliminado}<span>Editado</span>{/if}
                        <time datetime={m.fecha}>{horaCorta(m.fecha)}</time>
                        {#if v}<span class="flex items-center gap-0.5 text-jade"><Icono nombre="done-all" tam={14} />{v}</span>{/if}
                      </span>
                    </div>
                    {#if opciones.length}
                      <DropdownMenu.Root>
                        <DropdownMenu.Trigger aria-label="Acciones del mensaje">
                          {#snippet child({ props })}
                            <button {...props} type="button" class="grid size-8 flex-none place-items-center rounded-full text-tinta-3 opacity-0 group-hover:opacity-100 hover:bg-realce hover:text-tinta focus-visible:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-60">
                              <Icono nombre="more-horiz" tam={18} />
                            </button>
                          {/snippet}
                        </DropdownMenu.Trigger>
                        <DropdownMenu.Portal>
                          <DropdownMenu.Content align={r.mio ? 'end' : 'start'} sideOffset={4} collisionPadding={12} class="z-50 w-56 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
                            {#each opciones as o (o.accion)}
                              {#if o.peligro}<DropdownMenu.Separator class="my-1 h-px bg-linea" />{/if}
                              <DropdownMenu.Item onSelect={() => void actuar(o.accion, m)} class="flex h-9 cursor-default items-center gap-3 rounded-md px-3 text-sm outline-none data-highlighted:bg-realce {o.peligro ? 'text-rojo' : ''}">
                                <Icono nombre={o.icono} tam={19} />{o.etiqueta}
                              </DropdownMenu.Item>
                            {/each}
                          </DropdownMenu.Content>
                        </DropdownMenu.Portal>
                      </DropdownMenu.Root>
                    {/if}
                  </div>
                {/each}
              </div>
            </div>
          {/each}
        {/each}
      </div>
    {/if}
  </div>

  {#if canal?.puedeEscribir}
    <Redactor bind:this={redactor} canal={canalId} {respondiendo} {editando} oncancelar={() => (respondiendo = editando = null)} onenviar={enviar} />
  {:else if canal}
    <p class="border-t border-linea bg-papel px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center text-sm text-tinta-3">
      {esSistema ? 'Los avisos del sistema son solo de lectura.' : 'En este grupo solo escriben quienes eligió su dueño.'}
    </p>
  {/if}

  {#if arrastrando}
    <div class="pointer-events-none absolute inset-0 z-20 grid place-items-center border-2 border-dashed border-jade bg-jade-suave/80">
      <p class="flex items-center gap-2 font-semibold text-jade"><Icono nombre="upload-file" />Suelta para adjuntar</p>
    </div>
  {/if}
</section>

{#if visor}<VisorFotos fotos={visor.fotos} inicio={visor.inicio} oncerrar={() => (visor = null)} />{/if}

{#if reenviando}
  {@const m = reenviando}
  <Destinos
    titulo="Reenviar mensaje"
    accion="Reenviar"
    vista={extractoMensaje(m)}
    oncerrar={() => (reenviando = null)}
    onenviar={async (d) => {
      const canales = await chat.reenviar(m.id, d)
      reenviando = null
      avisos.exito(canales.length === 1 ? 'Mensaje reenviado.' : `Mensaje reenviado a ${canales.length} conversaciones.`)
    }} />
{/if}

{#if eliminando}
  <Confirmar titulo="Eliminar el mensaje" accion="Eliminar" variante="peligro" ocupado={borrando} onaceptar={eliminar} oncerrar={() => (eliminando = null)}>
    <p>{avisoEliminar(eliminando, canal, yo)}</p>
  </Confirmar>
{/if}
