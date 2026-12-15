<script lang="ts">
  /**
   * Programador de tareas: el latido y el plan de cada tarea, con ejecutar
   * ahora, pausar o reanudar, detener, ajustes e historial; las colas con sus
   * fallidos; y los comandos de consola del tema. Pide `config.editar`.
   * Se actualiza cada 15 s mientras la pestaña de tareas está a la vista.
   */
  import { onMount } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import ComandosPanel from '#lib/consola/ComandosPanel.svelte'
  import ComandosServidor from '#lib/consola/ComandosServidor.svelte'
  import type { ComandoServidor } from '#lib/dominio/consola/comandos.ts'
  import { CONFIGURACION_RELACIONADA, describirResumen, duracion, nuncaCorrio, proximaCorrida, salud, SALUD, type EstadoProgramador, type TareaProgramada } from '#lib/dominio/programador/tareas.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Ajustes from '#lib/programador/Ajustes.svelte'
  import Colas from '#lib/programador/Colas.svelte'
  import Historial from '#lib/programador/Historial.svelte'
  import { ajustarTarea, detenerTarea, ejecutarTarea, fetchProgramador } from '#lib/programador/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'

  type Pestana = 'tareas' | 'colas' | 'comandos'
  const CADA_MS = 15_000

  let estado = $state.raw<EstadoProgramador | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let ocupada = $state<string | null>(null)
  let actualizado = $state<Date | null>(null)
  let ahora = $state(new Date())
  let pestana = $state<Pestana>('tareas')
  let filtro = $state('')
  let soloProblemas = $state(false)
  let editando = $state.raw<TareaProgramada | null>(null)
  let historial = $state.raw<TareaProgramada | null>(null)
  let deteniendo = $state.raw<TareaProgramada | null>(null)
  let host = $state.raw<ComandoServidor[]>([])

  const tareas = $derived(estado?.tareas ?? [])
  const cuenta = $derived({
    detenidas: tareas.filter((t) => t.detenida).length,
    pausadas: tareas.filter((t) => !t.plan.activa).length,
    corriendo: tareas.filter((t) => t.enCurso).length,
    ajustadas: tareas.filter((t) => t.ajuste).length,
  })
  const sinCorrer = $derived(!!estado && nuncaCorrio(tareas))
  const visibles = $derived.by(() => {
    const q = filtro.trim().toLowerCase()
    return tareas.filter((t) => (!q || t.nombre.toLowerCase().includes(q) || t.codigo.includes(q)) && (!soloProblemas || !['bien', 'sin-correr', 'en-curso'].includes(salud(t))))
  })
  const pestanas = $derived<Array<{ id: Pestana; nombre: string }>>([
    { id: 'tareas', nombre: estado ? `Tareas (${tareas.length})` : 'Tareas' },
    { id: 'colas', nombre: estado?.fallidos ? `Colas (${estado.fallidos} fallidos)` : 'Colas' },
    { id: 'comandos', nombre: 'Comandos' },
  ])

  const fecha = (d: string | Date) => new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(new Date(d))
  const hora = (d: Date) => new Intl.DateTimeFormat('es-GT', { hour: 'numeric', minute: '2-digit', second: '2-digit' }).format(d)
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`
  const mensaje = (e: unknown) => (e instanceof HttpError && e.status === 403 ? 'El programador de tareas pide el permiso config.editar.' : textoDeError(e))

  async function cargar(silent = true) {
    cargando = true
    try {
      estado = await fetchProgramador(silent)
      actualizado = ahora = new Date()
      error = ''
    } catch (e) {
      error = mensaje(e)
    } finally {
      cargando = false
    }
  }

  /** Pone la tarea que devolvió el backend sin esperar la próxima carga. */
  function reemplazar(t: TareaProgramada) {
    if (estado) estado = { ...estado, tareas: estado.tareas.map((x) => (x.codigo === t.codigo ? t : x)) }
  }

  async function accion(t: TareaProgramada, clave: string, fn: () => Promise<void>) {
    ocupada = `${t.codigo}:${clave}`
    try {
      await fn()
    } catch (e) {
      avisos.error(mensaje(e))
    } finally {
      ocupada = null
    }
  }

  const ejecutar = (t: TareaProgramada) =>
    accion(t, 'ejecutar', async () => {
      await ejecutarTarea(t.codigo)
      avisos.exito(`«${t.nombre}» quedó en la cola; el worker la corre en unos segundos${t.plan.activa ? '' : ' (aunque esté pausada)'}.`)
      setTimeout(() => void cargar(), 4_000)
    })

  const pausar = (t: TareaProgramada, pausa: boolean) =>
    accion(t, 'pausar', async () => {
      reemplazar(await ajustarTarea(t.codigo, { activa: !pausa }))
      avisos.exito(pausa ? `«${t.nombre}» pausada: el horario no la corre hasta que la reanudes.` : `«${t.nombre}» reanudada.`)
    })

  async function detener() {
    const t = deteniendo
    if (!t) return
    await accion(t, 'detener', async () => {
      const r = await detenerTarea(t.codigo)
      reemplazar(r)
      avisos.exito(`«${t.nombre}» detenida${r.quitadosDeLaCola ? `; se quitaron ${r.quitadosDeLaCola} de la cola` : ''}.`)
    })
    deteniendo = null
  }

  onMount(() => {
    void cargar(false)
    const timer = setInterval(() => {
      ahora = new Date()
      if (document.visibilityState === 'visible' && pestana === 'tareas' && !editando) void cargar()
    }, CADA_MS)
    return () => clearInterval(timer)
  })

  function proxima(t: TareaProgramada) {
    if (!t.plan.activa) return 'pausada'
    const p = proximaCorrida(t, ahora)
    return p ? `hacia el ${fecha(p)}` : 'sin calcular'
  }
</script>

{#snippet dato(etiqueta: string, valor: string)}
  <div class="flex flex-col"><dt class="text-xs text-tinta-3">{etiqueta}</dt><dd class="text-sm tabular-nums">{valor}</dd></div>
{/snippet}

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-2">
    <Segmentado etiqueta="Vista" opciones={pestanas} valor={pestana} onelegir={(p) => (pestana = p)} />
    <span class="flex-1"></span>
    {#if cuenta.detenidas}<Pastilla etiqueta={plural(cuenta.detenidas, 'detenida', 'detenidas')} severidad="danger" />{/if}
    {#if cuenta.pausadas}<Pastilla etiqueta={plural(cuenta.pausadas, 'pausada', 'pausadas')} severidad="contrast" />{/if}
    {#if cuenta.corriendo}<Pastilla etiqueta="{cuenta.corriendo} corriendo" severidad="info" />{/if}
    {#if cuenta.ajustadas}<Pastilla etiqueta="{cuenta.ajustadas} con ajustes" severidad="secondary" />{/if}
    {#if estado && !cuenta.detenidas && !sinCorrer}<Pastilla etiqueta="Todas al día" severidad="success" />{/if}
    {#if actualizado}<span class="text-xs text-tinta-3">Actualizado {hora(actualizado)}</span>{/if}
    <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" onclick={() => cargar(false)} />
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  {#if sinCorrer}<p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar">Ninguna tarea ha corrido todavía. Revisa que estén arriba los contenedores <code>programador</code> y <code>worker</code>.</p>{/if}
  {#if estado?.fallidos && pestana !== 'colas'}
    <p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar">
      {plural(estado.fallidos, 'trabajo en segundo plano agotó', 'trabajos en segundo plano agotaron')} sus reintentos.
      <button type="button" class="font-medium underline underline-offset-2" onclick={() => (pestana = 'colas')}>Verlos en Colas</button>
    </p>
  {/if}

  {#if pestana === 'tareas'}
    <div class="flex flex-wrap items-center gap-3">
      <label class="relative min-w-48 flex-1">
        <span class="sr-only">Buscar tarea</span>
        <Icono nombre="search" class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
        <input type="search" class="{control} pl-9" placeholder="Buscar tarea" bind:value={filtro} />
      </label>
      <Interruptor activo={soloProblemas} oncambio={(v) => (soloProblemas = v)}>Solo con problemas o pausadas</Interruptor>
    </div>

    {#if cargando && !estado}
      <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    {:else if estado && !visibles.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Ninguna tarea coincide.</p>
    {:else}
      <ul class="flex flex-col divide-y divide-linea rounded-lg border border-linea bg-papel">
        {#each visibles as t (t.codigo)}
          {@const s = SALUD[salud(t)]}
          {@const rel = CONFIGURACION_RELACIONADA[t.codigo]}
          <li class="relative flex flex-col gap-3 p-4 {t.plan.activa ? '' : 'bg-anden/40'}">
            {#if t.detenida}<span class="absolute inset-y-0 left-0 w-1 bg-rojo" aria-hidden="true"></span>
            {:else if t.enCurso}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
            <div class="flex flex-wrap items-start gap-x-3 gap-y-2">
              <div class="min-w-0 basis-full @2xl:flex-1 @2xl:basis-0">
                <span class="block font-medium">{t.nombre}</span>
                <span class="block text-xs text-tinta-3">{t.cuando}{t.ajuste ? ' (ajustada)' : ''}, cola {t.cola}, <code>{t.codigo}</code></span>
              </div>
              <Pastilla etiqueta={s.etiqueta} severidad={s.severidad} />
              {#if t.esperando}<Pastilla etiqueta="{t.esperando} en cola" severidad="secondary" />{/if}
              <div class="ml-auto flex flex-wrap items-center gap-1">
                <Boton tam="sm" icono="play_arrow" ocupado={ocupada === `${t.codigo}:ejecutar`} disabled={ocupada !== null} onclick={() => ejecutar(t)}>Ejecutar ahora</Boton>
                {#if t.plan.activa}
                  <Boton variante="quieto" tam="sm" icono="pause" title="Pausar: el horario deja de correrla" aria-label="Pausar" disabled={ocupada !== null} onclick={() => pausar(t, true)} />
                {:else}
                  <Boton variante="quieto" tam="sm" icono="play_circle" class="text-jade" title="Reanudar" aria-label="Reanudar" disabled={ocupada !== null} onclick={() => pausar(t, false)} />
                {/if}
                <Boton variante="quieto" tam="sm" icono="stop_circle" class="text-rojo" title="Detener: pausa y quita de la cola lo que espera" aria-label="Detener" disabled={ocupada !== null} onclick={() => (deteniendo = t)} />
                <Boton variante="quieto" tam="sm" icono="tune" title="Ajustes" aria-label="Ajustes" onclick={() => (editando = t)} />
                <Boton variante="quieto" tam="sm" icono="history" title="Historial" aria-label="Historial" onclick={() => (historial = t)} />
              </div>
            </div>
            <dl class="grid grid-cols-2 gap-x-6 gap-y-2 @2xl:grid-cols-4">
              {@render dato('Última buena', t.ultimoExito ? fecha(t.ultimoExito) : 'Nunca')}
              {@render dato('Último intento', t.ultimoInicio ? `${fecha(t.ultimoInicio)}${t.resultado === 'omitida' ? ' (omitida: la anterior seguía)' : t.duracionMs !== null && !t.enCurso ? `, ${duracion(t.duracionMs)}` : ''}` : 'Nunca')}
              {@render dato('Próxima', proxima(t))}
              {@render dato('Corridas', `${t.corridas}${t.fallosSeguidos ? `, ${plural(t.fallosSeguidos, 'fallo seguido', 'fallos seguidos')}` : ''}`)}
            </dl>
            {#if t.parametros.length}
              <p class="text-xs text-tinta-3">{t.parametros.map((p) => `${p.etiqueta}: ${t.plan.parametros[p.clave]} ${p.unidad}`).join('; ')}</p>
            {/if}
            {#if t.resultado === 'error' && t.error}<p class="text-sm break-words text-rojo">{t.error}</p>
            {:else if describirResumen(t.resumen)}<p class="text-xs break-words text-tinta-3">Última corrida: {describirResumen(t.resumen)}</p>{/if}
            {#if rel}<a class="self-start text-xs font-medium text-jade underline-offset-2 hover:underline" href={enlace(rel.ruta, {}, rel.query)}>Configurar lo que hace: {rel.etiqueta}</a>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  {:else if pestana === 'colas'}
    <Colas oncambio={() => cargar()} />
  {:else}
    <div class="flex flex-col gap-6">
      <ComandosPanel tema="programador" oncatalogo={(c) => (host = c.host)} />
      {#if host.length}<ComandosServidor comandos={host} />{/if}
    </div>
  {/if}
</div>

{#if editando}
  <Ajustes tarea={editando} onlisto={(t) => { reemplazar(t); editando = null }} oncerrar={() => (editando = null)} />
{/if}
{#if historial}
  <Historial tarea={historial} dias={estado?.historialDias ?? 14} oncerrar={() => (historial = null)} />
{/if}
{#if deteniendo}
  <Confirmar titulo="¿Detener «{deteniendo.nombre}»?" accion="Detener" variante="peligro" ocupado={ocupada === `${deteniendo.codigo}:detener`} onaceptar={detener} oncerrar={() => (deteniendo = null)}>
    Se pausa (el horario deja de correrla) y se quita de la cola lo que espera. Si ahora mismo está corriendo, esa corrida termina sola: el worker no se corta a medias.
  </Confirmar>
{/if}
