<script lang="ts">
  /**
   * Mensajes predeterminados del chat: avisos que salen solos a «Bitácora del
   * sistema» de quienes se elija (al iniciar una salida, al cierre del día, a
   * una hora o cuando la revisión de la madrugada encuentra una anomalía).
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import PredeterminadoFormulario from '#lib/chat/PredeterminadoFormulario.svelte'
  import { activarPredeterminado, eliminarPredeterminado, fetchPredeterminados, probarPredeterminado } from '#lib/chat/predeterminados.ts'
  import { cuandoSale, textoAudiencia, type CodigoTipo, type MensajePredeterminado, type OpcionesPredeterminados } from '#lib/dominio/chat/predeterminados.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'

  const ICONOS: Record<CodigoTipo, string> = {
    libre: 'chat-outline',
    salida_iniciada: 'departure-board',
    anomalia_reasignacion: 'swap-horiz',
    anomalia_tarifa: 'sell-outline',
    anomalia_gps: 'speed-outline',
    ventas_dia: 'point-of-sale',
    desempeno_dia: 'monitoring',
  }
  const formato = new Intl.DateTimeFormat('es-GT', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'America/Guatemala' })

  let mensajes = $state.raw<MensajePredeterminado[]>([])
  let opciones = $state.raw<OpcionesPredeterminados | null>(null)
  let cargando = $state(true)
  let error = $state('')
  let editando = $state<{ mensaje: MensajePredeterminado | null } | null>(null)
  let borrando = $state<MensajePredeterminado | null>(null)
  let ocupado = $state<{ id: number; que: 'activo' | 'probar' | 'borrar' } | null>(null)

  const activos = $derived(mensajes.filter((m) => m.activo).length)
  const contenido = (m: MensajePredeterminado) =>
    [m.texto, m.archivos.length ? `${m.archivos.length} ${m.archivos.length === 1 ? 'adjunto' : 'adjuntos'}` : null].filter(Boolean).join(', ')

  async function cargar() {
    cargando = true
    error = ''
    try {
      const r = await fetchPredeterminados()
      mensajes = r.mensajes
      opciones = r.opciones
    } catch (e) {
      error = textoDeError(e)
    } finally {
      cargando = false
    }
  }
  onMount(cargar)

  function reemplazar(m: MensajePredeterminado) {
    const previo = mensajes.find((x) => x.id === m.id)
    mensajes = previo
      ? mensajes.map((x) => (x.id === m.id ? { ...x, ...m, ultimoEnvio: x.ultimoEnvio, envios: x.envios } : x))
      : [...mensajes, m].sort((a, b) => a.nombre.localeCompare(b.nombre))
  }

  async function activar(m: MensajePredeterminado, activo: boolean) {
    ocupado = { id: m.id, que: 'activo' }
    try {
      reemplazar(await activarPredeterminado(m.id, activo))
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = null
    }
  }

  async function probar(m: MensajePredeterminado) {
    ocupado = { id: m.id, que: 'probar' }
    try {
      await probarPredeterminado(m.id)
      avisos.exito('Te llegó a «Bitácora del sistema» en el chat.')
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = null
    }
  }

  async function eliminar() {
    const m = borrando
    if (!m) return
    ocupado = { id: m.id, que: 'borrar' }
    try {
      await eliminarPredeterminado(m.id)
      mensajes = mensajes.filter((x) => x.id !== m.id)
      avisos.exito(`«${m.nombre}» eliminado.`)
      borrando = null
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = null
    }
  }
</script>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-end justify-between gap-3">
    <p class="max-w-2xl text-sm text-tinta-2">
      Llegan a «Bitácora del sistema» en el chat de cada destinatario: al iniciar una salida, al cierre del día, a la hora que elijas o cuando la revisión de la madrugada encuentra una anomalía.
    </p>
    <Boton variante="principal" icono="add" disabled={!opciones} onclick={() => (editando = { mensaje: null })}>Nuevo mensaje</Boton>
  </div>

  {#if error}
    <div class="flex items-center justify-between gap-3 rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">
      <span>{error}</span>
      <Boton variante="quieto" tam="sm" onclick={cargar}>Reintentar</Boton>
    </div>
  {/if}

  {#if cargando}
    <div class="flex flex-col gap-2" aria-hidden="true">
      {#each [0, 1, 2] as i (i)}<div class="h-24 animate-pulse rounded-lg bg-realce"></div>{/each}
    </div>
  {:else if !mensajes.length && !error}
    <div class="flex flex-col items-center gap-3 rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">
      <Icono nombre="campaign-outline" tam={28} class="text-tinta-3" />
      <p>Todavía no hay mensajes predeterminados.</p>
      <Boton icono="add" disabled={!opciones} onclick={() => (editando = { mensaje: null })}>Crear el primero</Boton>
    </div>
  {:else if mensajes.length}
    <p class="text-sm text-tinta-3">{activos} de {mensajes.length} {mensajes.length === 1 ? 'activo' : 'activos'}</p>
    <ul class="flex flex-col divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
      {#each mensajes as m (m.id)}
        <li class="relative flex flex-col gap-3 p-4 @3xl:flex-row @3xl:items-center @3xl:gap-5">
          {#if m.activo}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
          <div class="flex min-w-0 flex-1 items-start gap-3 {m.activo ? '' : 'opacity-60'}">
            <span class="grid size-9 shrink-0 place-items-center rounded-md bg-realce text-tinta-2"><Icono nombre={ICONOS[m.tipo] ?? 'campaign-outline'} /></span>
            <div class="flex min-w-0 flex-col gap-1">
              <h2 class="truncate font-semibold">{m.nombre}</h2>
              <p class="text-sm text-tinta-2">{m.tipo === 'libre' ? 'Mensaje propio' : m.tipoNombre}{m.empresa ? `, ${m.empresa.nombre}` : ''}</p>
              <dl class="mt-1 grid gap-x-5 gap-y-1 text-sm @xl:grid-cols-2">
                <div class="flex min-w-0 items-center gap-1.5"><dt class="text-tinta-3"><Icono nombre="schedule" tam={16} /><span class="sr-only">Cuándo sale</span></dt><dd class="truncate">{cuandoSale(m, opciones?.horaCierre ?? '22:00')}</dd></div>
                <div class="flex min-w-0 items-center gap-1.5"><dt class="text-tinta-3"><Icono nombre="group-outline" tam={16} /><span class="sr-only">A quién</span></dt><dd class="truncate">{textoAudiencia(m)}</dd></div>
                {#if m.texto || m.archivos.length}
                  <div class="flex min-w-0 items-center gap-1.5 @xl:col-span-2"><dt class="text-tinta-3"><Icono nombre="chat-outline" tam={16} /><span class="sr-only">Contenido</span></dt><dd class="truncate text-tinta-2">{contenido(m)}</dd></div>
                {/if}
                <div class="flex min-w-0 items-center gap-1.5 @xl:col-span-2"><dt class="text-tinta-3"><Icono nombre="send-outline" tam={16} /><span class="sr-only">Envíos</span></dt><dd class="truncate text-tinta-3">{m.ultimoEnvio ? `Último envío el ${formato.format(new Date(m.ultimoEnvio))}, ${m.envios} en total` : 'Aún no se ha enviado'}</dd></div>
              </dl>
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-2 @3xl:justify-end">
            <Interruptor activo={m.activo} deshabilitado={ocupado?.id === m.id} oncambio={(v) => activar(m, v)}>{m.activo ? 'Activo' : 'Inactivo'}</Interruptor>
            <div class="flex gap-1">
              <Boton variante="quieto" tam="sm" icono="science-outline" ocupado={ocupado?.id === m.id && ocupado.que === 'probar'} title="Te llega solo a ti, ahora" onclick={() => probar(m)}>Probar</Boton>
              <Boton variante="quieto" tam="sm" icono="edit-outline" disabled={!opciones} onclick={() => (editando = { mensaje: m })}>Editar</Boton>
              <Boton variante="quieto" tam="sm" icono="delete-outline" aria-label="Eliminar {m.nombre}" onclick={() => (borrando = m)} />
            </div>
          </div>
        </li>
      {/each}
    </ul>
  {/if}
</div>

{#if editando && opciones}
  <PredeterminadoFormulario mensaje={editando.mensaje} {opciones} onlisto={(m) => { reemplazar(m); editando = null }} oncerrar={() => (editando = null)} />
{/if}

{#if borrando}
  <Confirmar titulo="¿Eliminar «{borrando.nombre}»?" accion="Eliminar" variante="peligro" ocupado={ocupado?.que === 'borrar'} onaceptar={eliminar} oncerrar={() => (borrando = null)}>
    Deja de enviarse. Lo que ya se envió sigue en el chat.
  </Confirmar>
{/if}
