<script lang="ts">
  /**
   * Redactar: en cuanto se escribe algo nace el borrador y se guarda solo
   * mientras se escribe (y al cerrar la pestaña, con `keepalive`). Cerrar no lo
   * pierde: queda en Borradores hasta enviarlo o descartarlo. Una respuesta o
   * un reenvío llegan ya armados por el servidor (destinatarios, asunto, cita
   * y, al reenviar, los adjuntos).
   */
  import { tick, untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { mismaRedaccion, redaccionVacia, tamano } from '#lib/dominio/correo/modelo.ts'
  import type { Adjunto, Correo, Redaccion } from '#lib/dominio/correo/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import * as api from './api.ts'
  import CampoDestinatarios from './CampoDestinatarios.svelte'
  import { correo } from './estado.svelte.ts'

  let {
    borrador,
    oncreado,
    oncerrar,
    onenviado,
  }: { borrador: number | null; oncreado: (id: number) => void; oncerrar: (guardado: boolean) => void; onenviado: (c: Correo) => void } = $props()

  /** Espera tras la última tecla antes de guardar. */
  const PAUSA_MS = 800

  let id = $state<number | null>(untrack(() => borrador))
  let r = $state<Redaccion>({ para: [], cc: [], cco: [], asunto: '', texto: '' })
  let adjuntos = $state<Adjunto[]>([])
  let subidas = $state<{ clave: number; nombre: string; avance: number }[]>([])
  let copias = $state(false)
  let cargando = $state(untrack(() => borrador !== null))
  let enviando = $state(false)
  let guardado = $state<'nada' | 'guardando' | 'guardado' | 'error'>('nada')
  let origen = $state<number | null>(null)
  let preguntar = $state<'asunto' | 'descartar' | null>(null)
  let campoPara = $state<CampoDestinatarios | null>(null)
  let campoCc = $state<CampoDestinatarios | null>(null)
  let campoCco = $state<CampoDestinatarios | null>(null)
  let areaTexto = $state<HTMLTextAreaElement | null>(null)

  const copia = (): Redaccion => $state.snapshot(r)
  /** Lo último que quedó en el servidor (para no guardar lo mismo dos veces). */
  let enServidor: Redaccion = copia()
  let descartado = false
  let enviado = false

  const dominio = $derived(correo.estado?.direccion.split('@')[1] ?? 'sistemafdn.com')
  const hayExternos = $derived([...r.para, ...r.cc, ...r.cco].some((d) => !d.direccion.endsWith(`@${dominio}`)))
  const titulo = $derived(origen ? (r.asunto.toLowerCase().startsWith('rv:') ? 'Reenviar' : 'Responder') : 'Mensaje nuevo')
  const sinDestinatarios = $derived(!r.para.length && !r.cc.length && !r.cco.length)

  $effect(() => {
    untrack(() => void abrir())
    window.addEventListener('pagehide', alIrse)
    return () => {
      window.removeEventListener('pagehide', alIrse)
      clearTimeout(temporizador)
      if (enviado || descartado) return
      if (id !== null) alIrse()
      else if (!redaccionVacia(copia())) void api.crearBorrador(copia()).then(() => correo.refrescarEstado(true)).catch(() => undefined)
    }
  })

  async function abrir() {
    if (id !== null) {
      try {
        const b = await api.fetchCorreo(id)
        if (b.carpeta !== 'borradores') throw new Error('Ese correo ya se envió.')
        r = { para: b.para, cc: b.cc, cco: b.cco, asunto: b.asunto, texto: b.texto }
        adjuntos = b.adjuntos
        origen = b.origen
        copias = b.cc.length > 0 || b.cco.length > 0
        enServidor = copia()
        guardado = 'guardado'
      } catch (e) {
        avisos.error(textoDeError(e) || 'No se pudo abrir el borrador.')
        return oncerrar(false)
      } finally {
        cargando = false
      }
    }
    await tick()
    // Una respuesta empieza arriba de la cita; un correo nuevo, por el destinatario.
    if (r.para.length || r.cc.length) {
      areaTexto?.focus()
      areaTexto?.setSelectionRange(0, 0)
      areaTexto?.scrollTo({ top: 0 })
    } else campoPara?.enfocar()
  }

  // Guardado mientras se escribe.
  let temporizador: ReturnType<typeof setTimeout> | undefined
  /** Los guardados van en fila: nunca dos a la vez (y nunca dos borradores nuevos). */
  let fila: Promise<void> = Promise.resolve()

  $effect(() => {
    JSON.stringify(r)
    if (untrack(() => cargando) || enviado || descartado) return
    clearTimeout(temporizador)
    temporizador = setTimeout(() => void guardar(), untrack(() => id) === null ? PAUSA_MS / 2 : PAUSA_MS)
  })

  function guardar(forzarCreacion = false): Promise<void> {
    clearTimeout(temporizador)
    fila = fila.then(async () => {
      if (enviado || descartado) return
      const ahora = copia()
      if (id === null) {
        if (redaccionVacia(ahora) && !forzarCreacion) return
      } else if (mismaRedaccion(ahora, enServidor)) return
      guardado = 'guardando'
      try {
        if (id === null) {
          const b = await api.crearBorrador(ahora)
          id = b.id
          oncreado(b.id)
          void correo.refrescarEstado(true)
        } else await api.guardarBorrador(id, ahora)
        enServidor = ahora
        guardado = mismaRedaccion(copia(), enServidor) ? 'guardado' : 'guardando'
      } catch {
        guardado = 'error'
      }
    })
    return fila
  }

  /** Se cierra la pestaña: lo último sale aunque la página se corte. */
  function alIrse() {
    if (id !== null && !enviado && !descartado && !mismaRedaccion(copia(), enServidor)) void api.guardarAlSalir(id, copia())
  }

  // Adjuntos.
  let claves = 0
  async function adjuntar(e: Event & { currentTarget: HTMLInputElement }) {
    const archivos = [...(e.currentTarget.files ?? [])]
    e.currentTarget.value = ''
    if (!archivos.length) return
    if (id === null) await guardar(true)
    const borradorId = id
    if (borradorId === null) return avisos.error('No se pudo crear el borrador para adjuntar.')
    for (const archivo of archivos) {
      const clave = ++claves
      subidas.push({ clave, nombre: archivo.name, avance: 0 })
      try {
        const a = await api.subirAdjunto(borradorId, archivo, (f) => {
          const s = subidas.find((x) => x.clave === clave)
          if (s) s.avance = f
        })
        adjuntos.push(a)
      } catch (err) {
        avisos.error(`${archivo.name}: ${textoDeError(err) || 'no se pudo subir.'}`)
      } finally {
        subidas = subidas.filter((x) => x.clave !== clave)
      }
    }
  }

  async function quitar(a: Adjunto) {
    if (id === null) return
    adjuntos = adjuntos.filter((x) => x.id !== a.id)
    await api.quitarAdjunto(id, a.id).catch(() => avisos.error('No se pudo quitar el adjunto.'))
  }

  // Enviar, cerrar, descartar.
  async function enviar() {
    if (enviando || subidas.length) return
    campoPara?.confirmar()
    campoCc?.confirmar()
    campoCco?.confirmar()
    await tick()
    if (sinDestinatarios) return avisos.aviso('Agrega al menos un destinatario.')
    if (!r.asunto.trim()) return void (preguntar = 'asunto')
    await enviarYa()
  }

  async function enviarYa() {
    preguntar = null
    enviando = true
    try {
      if (id === null) await guardar(true)
      await fila
      if (id === null) throw new Error('No se pudo guardar el borrador.')
      const salida = await api.enviarBorrador(id, copia())
      enviado = true
      void correo.refrescarEstado(true)
      onenviado(salida)
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo enviar.')
    } finally {
      enviando = false
    }
  }

  async function cerrar() {
    await guardar()
    oncerrar(id !== null && !redaccionVacia(copia()))
  }

  async function quitarlo() {
    descartado = true
    clearTimeout(temporizador)
    await fila
    if (id !== null) await api.descartarBorrador(id).catch(() => undefined)
    void correo.refrescarEstado(true)
    if (correo.vista === 'borradores') void correo.cargar(true)
    avisos.info('Borrador descartado.')
    oncerrar(false)
  }

  function descartar() {
    if (redaccionVacia(copia()) && !adjuntos.length) return void quitarlo()
    preguntar = 'descartar'
  }

  function alTeclear(e: KeyboardEvent) {
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      void enviar()
    }
  }
  const boton = 'grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta'
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section class="flex h-full min-h-0 flex-col bg-papel" aria-label={titulo} onkeydown={alTeclear}>
  <header class="flex h-14 flex-none items-center gap-2 border-b border-linea px-2">
    <button type="button" class="{boton} @3xl/correo:hidden" aria-label="Cerrar (se guarda el borrador)" onclick={cerrar}><Icono nombre="arrow-back" /></button>
    <h2 class="min-w-0 flex-1 truncate pl-2 font-semibold">{titulo}</h2>
    <span class="flex items-center gap-1 text-xs {guardado === 'error' ? 'text-rojo' : 'text-tinta-3'}" aria-live="polite">
      {#if guardado === 'guardando'}Guardando…{:else if guardado === 'guardado'}<Icono nombre="cloud-done-outline" tam={16} />Borrador guardado{:else if guardado === 'error'}<Icono nombre="cloud-off-outline" tam={16} />Sin guardar{/if}
    </span>
    <button type="button" class="{boton} hidden @3xl/correo:grid" aria-label="Cerrar (se guarda el borrador)" title="Cerrar (se guarda el borrador)" onclick={cerrar}><Icono nombre="close" /></button>
  </header>

  {#if cargando}
    <div class="flex flex-col gap-3 p-5" aria-hidden="true"><span class="h-9 animate-pulse rounded bg-realce"></span><span class="h-9 animate-pulse rounded bg-realce"></span><span class="h-40 animate-pulse rounded bg-realce"></span></div>
  {:else}
    <div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 @3xl/correo:px-6">
      <p class="flex min-h-11 items-center gap-2 border-b border-linea text-sm">
        <span class="w-10 flex-none text-tinta-3">De</span>
        <span class="truncate">{correo.estado?.nombre} <span class="text-tinta-3">{correo.estado?.direccion}</span></span>
      </p>
      <CampoDestinatarios bind:this={campoPara} etiqueta="Para" valor={r.para} {dominio} oncambio={(v) => (r.para = v)}>
        {#if !copias}<button type="button" class="h-7 flex-none rounded px-2 text-sm text-tinta-2 hover:bg-realce" onclick={(e) => (e.stopPropagation(), (copias = true))}>Cc Cco</button>{/if}
      </CampoDestinatarios>
      {#if copias}
        <CampoDestinatarios bind:this={campoCc} etiqueta="Cc" valor={r.cc} {dominio} oncambio={(v) => (r.cc = v)} />
        <CampoDestinatarios bind:this={campoCco} etiqueta="Cco" valor={r.cco} {dominio} oncambio={(v) => (r.cco = v)} />
      {/if}
      {#if hayExternos && !correo.estado?.externo}
        <p class="mt-2 flex items-center gap-1.5 rounded-md bg-rojo-suave px-3 py-2 text-xs text-rojo"><Icono nombre="block" tam={16} />Solo puedes escribir a direcciones de la empresa (@{dominio}).</p>
      {:else if hayExternos}
        <p class="mt-2 flex items-center gap-1.5 rounded-md bg-ambar-suave px-3 py-2 text-xs text-ambar"><Icono nombre="public" tam={16} />Va también fuera de la empresa.</p>
      {/if}
      <input bind:value={r.asunto} type="text" placeholder="Asunto" aria-label="Asunto" maxlength="255" class="h-11 flex-none border-b border-linea bg-transparent text-sm font-medium outline-none placeholder:font-normal placeholder:text-tinta-3 focus:border-jade" />
      <textarea bind:this={areaTexto} bind:value={r.texto} aria-label="Mensaje" placeholder="Escribe tu mensaje" class="min-h-48 flex-1 resize-none bg-transparent py-3 text-[0.95rem] leading-relaxed outline-none placeholder:text-tinta-3"></textarea>

      {#if adjuntos.length || subidas.length}
        <ul class="flex flex-wrap gap-2 pb-3">
          {#each adjuntos as a (a.id)}
            <li class="inline-flex h-8 max-w-full items-center gap-1.5 rounded-full border border-linea bg-anden pr-1 pl-3 text-sm">
              <Icono nombre={a.imagen ? 'image-outline' : 'draft-outline'} tam={16} class="text-tinta-3" />
              <span class="max-w-48 truncate">{a.nombre}</span><span class="text-xs text-tinta-3">{tamano(a.tamano)}</span>
              <button type="button" class="grid size-6 place-items-center rounded-full text-tinta-3 hover:bg-linea hover:text-tinta" aria-label="Quitar {a.nombre}" onclick={() => quitar(a)}><Icono nombre="close" tam={14} /></button>
            </li>
          {/each}
          {#each subidas as s (s.clave)}
            <li class="relative inline-flex h-8 items-center gap-1.5 overflow-hidden rounded-full border border-linea px-3 text-sm text-tinta-2">
              <span class="absolute inset-y-0 left-0 bg-jade-suave" style="width: {Math.round(s.avance * 100)}%"></span>
              <Icono nombre="upload" tam={16} class="relative" /><span class="relative max-w-48 truncate">{s.nombre}</span><span class="relative text-xs tabular-nums">{Math.round(s.avance * 100)} %</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>

    <footer class="flex flex-none items-center gap-2 border-t border-linea px-3 py-2.5 pb-[calc(0.625rem+env(safe-area-inset-bottom))]">
      <Boton variante="principal" icono="send" ocupado={enviando} disabled={sinDestinatarios || subidas.length > 0} onclick={enviar}>Enviar</Boton>
      <label class="{boton} cursor-pointer" title="Adjuntar (hasta 10 MB cada uno)">
        <span class="sr-only">Adjuntar archivos</span>
        <Icono nombre="attach-file" />
        <input type="file" multiple class="sr-only" onchange={adjuntar} />
      </label>
      <span class="flex-1"></span>
      <span class="hidden text-xs text-tinta-3 @xl/correo:inline">Ctrl + Enter envía</span>
      <button type="button" class="{boton} hover:text-rojo" aria-label="Descartar el borrador" title="Descartar el borrador" onclick={descartar}><Icono nombre="delete-outline" /></button>
    </footer>
  {/if}
</section>

{#if preguntar === 'asunto'}
  <Confirmar titulo="Enviar sin asunto" accion="Enviar" ocupado={enviando} onaceptar={enviarYa} oncerrar={() => (preguntar = null)}>
    <p>El correo no tiene asunto. ¿Lo envías así?</p>
  </Confirmar>
{:else if preguntar === 'descartar'}
  <Confirmar titulo="Descartar el borrador" accion="Descartar" variante="peligro" onaceptar={quitarlo} oncerrar={() => (preguntar = null)}>
    <p>Se elimina lo escrito y sus adjuntos.</p>
  </Confirmar>
{/if}
