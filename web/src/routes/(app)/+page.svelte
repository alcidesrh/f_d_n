<script lang="ts">
  /**
   * Tablero (la portada). Arriba, cómo se reparte lo vendido, con su propio
   * día o rango. Debajo, con el periodo y las empresas que se suman (recordados), las cifras
   * contra el periodo anterior como un letrero de andén, los paneles (demanda
   * por día y hora, rendimiento por ruta, la operación de hoy y el saldo de
   * las agencias) y lo que pide atención. Se actualiza sola cada 5 minutos
   * mientras la pestaña se ve. Sin el permiso de reportes, accesos directos a
   * lo que sí puede abrir. Los videos del sistema nuevo, para todos menos los
   * administradores del sistema.
   */
  import { onDestroy, onMount, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { OCUPACION_BAJA, OCUPACION_SATURADA, porciento } from '#lib/dominio/tablero/formato.ts'
  import type { DiasTablero, Tablero } from '#lib/dominio/tablero/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import { destino, enlace, pantalla, resolver } from '#lib/pantallas.ts'
  import Alertas from '#lib/tablero/Alertas.svelte'
  import Cifras from '#lib/tablero/Cifras.svelte'
  import CoberturaAgencias from '#lib/tablero/CoberturaAgencias.svelte'
  import Distribucion from '#lib/tablero/Distribucion.svelte'
  import MapaDemanda from '#lib/tablero/MapaDemanda.svelte'
  import OperacionHoy from '#lib/tablero/OperacionHoy.svelte'
  import Panel from '#lib/tablero/Panel.svelte'
  import RendimientoRutas from '#lib/tablero/RendimientoRutas.svelte'
  import Videos from '#lib/tablero/Videos.svelte'
  import { fetchTablero } from '#lib/tablero/api.ts'
  import { elegirEmpresas } from '#lib/dominio/tablero/dias.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'

  const PERIODOS: { id: DiasTablero; nombre: string }[] = [
    { id: 1, nombre: 'Hoy' },
    { id: 7, nombre: '7 días' },
    { id: 30, nombre: '30 días' },
    { id: 90, nombre: '90 días' },
  ]
  const ACCESOS = ['venta', 'boletos', 'salidas', 'salidas-chequeo', 'seguimiento', 'chat']
  const ACTUALIZAR_MS = 5 * 60_000
  const clave = (k: string) => `fdn:tablero.${k}:${sesion.user ?? ''}`

  /** Una dirección de la app que el usuario puede abrir, o null (también para lo que no es de la app). */
  function permitido(ruta: string | null): string | null {
    if (!ruta || !ruta.startsWith('/') || ruta.startsWith('//')) return null
    const c = resolver(ruta.split(/[?#]/)[0]!)
    return c && acceso.puedeEntrar(destino(c)) ? ruta : null
  }
  const accesos = $derived(
    ACCESOS.flatMap((n) => {
      const p = pantalla(n)
      const href = enlace(n)
      return p && href && permitido(href) ? [{ href, titulo: p.titulo, icono: p.icono }] : []
    }),
  )

  /** Lo recordado; la empresa única de antes (`empresa`) pasa a ser una lista. */
  function leer(): { dias: DiasTablero; empresas: number[] } {
    try {
      const p = JSON.parse(localStorage.getItem(clave('preferencias')) ?? '{}') as { dias?: number; empresa?: number | null; empresas?: unknown }
      const empresas = Array.isArray(p.empresas) ? p.empresas.filter((x): x is number => Number.isInteger(x) && x > 0) : typeof p.empresa === 'number' ? [p.empresa] : []
      return { dias: PERIODOS.some((x) => x.id === p.dias) ? (p.dias as DiasTablero) : 7, empresas }
    } catch {
      return { dias: 7, empresas: [] }
    }
  }
  const inicial = leer()
  let dias = $state<DiasTablero>(inicial.dias)
  /** Vacía = todas las del alcance. */
  let elegidas = $state<number[]>(inicial.empresas)
  let datos = $state<Tablero | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let sinPermiso = $state(false)

  let pedido = 0
  async function cargar(silencioso = false) {
    const n = ++pedido
    cargando = true
    if (!silencioso) error = ''
    try {
      const r = await fetchTablero(dias, elegidas, silencioso)
      if (n !== pedido) return
      datos = r
      error = ''
      // Lo recordado puede traer empresas que ya no están: quedan las que sí.
      const limpias = elegirEmpresas(elegidas, r.empresas.map((e) => e.id))
      if (limpias.join() !== elegidas.join()) elegidas = limpias
    } catch (e) {
      if (n !== pedido) return
      if (e instanceof HttpError && e.status === 403) sinPermiso = true
      else if (!silencioso || !datos) error = `No se pudo cargar el tablero: ${textoDeError(e)}`
    } finally {
      if (n === pedido) cargando = false
    }
  }

  $effect(() => {
    const p = { dias, empresas: elegidas }
    try {
      localStorage.setItem(clave('preferencias'), JSON.stringify(p))
    } catch {
      /* sin almacenamiento: solo no se recuerda */
    }
    untrack(() => cargar())
  })

  let temporizador: ReturnType<typeof setInterval> | undefined
  function alVolver() {
    if (document.visibilityState === 'visible' && datos && !sinPermiso && Date.now() - new Date(datos.generado).getTime() > ACTUALIZAR_MS) void cargar(true)
  }
  onMount(() => {
    temporizador = setInterval(() => document.visibilityState === 'visible' && !sinPermiso && void cargar(true), ACTUALIZAR_MS)
    document.addEventListener('visibilitychange', alVolver)
  })
  onDestroy(() => {
    clearInterval(temporizador)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', alVolver)
  })

  function marcar(id: number, si: boolean) {
    if (!datos) return
    const todas = datos.empresas.map((e) => e.id)
    const base = elegidas.length ? elegidas : todas
    if (!si && base.length === 1) return // al menos una
    elegidas = elegirEmpresas(si ? [...base, id] : base.filter((x) => x !== id), todas)
  }
  const marcada = (id: number) => !elegidas.length || elegidas.includes(id)

  const saldos = $derived(permitido(enlace('agencia-saldos')))
  const actualizado = $derived(datos ? new Date(datos.generado).toLocaleTimeString('es-GT', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Guatemala' }) : '')
</script>

<svelte:head><title>Tablero · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex max-w-[90rem] flex-col gap-5 px-4 py-5 md:px-6">
  {#if acceso.datos && !acceso.datos.sistema}<Videos clave={clave('videos')} />{/if}

  {#if sinPermiso}
    <section aria-label="Accesos directos" class="flex flex-col gap-3">
      <h1 class="letrero text-3xl font-bold">¿Qué vas a hacer hoy?</h1>
      {#if accesos.length}
        <div class="grid grid-cols-2 gap-3 @2xl:grid-cols-3">
          {#each accesos as a (a.href)}
            <a href={a.href} class="flex items-center gap-3 rounded-lg border border-linea bg-papel px-4 py-4 font-medium hover:border-jade hover:bg-jade-suave/40">
              <Icono nombre={a.icono ?? 'arrow-forward'} class="text-jade" tam={24} />{a.titulo}
            </a>
          {/each}
        </div>
      {:else}
        <p class="text-tinta-2">Abre el menú para ver las pantallas que tienes.</p>
      {/if}
    </section>
  {:else}
    <Distribucion clave={clave('distribucion')} />

    <h1 class="sr-only">Tablero</h1>
    <div class="flex flex-wrap items-center justify-center gap-x-5 gap-y-3 pt-2" role="group" aria-label="Periodo y empresas de las cifras">
      <Segmentado opciones={PERIODOS} valor={dias} onelegir={(d) => (dias = d)} etiqueta="Periodo" />
      {#if datos && !datos.alcance.fija && datos.empresas.length > 1}
        <fieldset class="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <legend class="sr-only">Empresas que se suman</legend>
          {#each datos.empresas as e (e.id)}
            <label class="inline-flex items-center gap-1.5"><input type="checkbox" class="size-4 accent-[var(--jade)]" checked={marcada(e.id)} onchange={(ev) => marcar(e.id, ev.currentTarget.checked)} />{e.nombre}</label>
          {/each}
        </fieldset>
      {/if}
      <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} onclick={() => cargar()} title={actualizado ? `Actualizado a las ${actualizado}` : undefined}>Actualizar</Boton>
    </div>

    {#if error}
      <p class="flex items-center gap-2 rounded-md bg-rojo-suave px-4 py-3 text-sm text-rojo" role="alert"><Icono nombre="error" />{error}</p>
    {/if}

    {#if datos}
      <div class="flex flex-col gap-5 transition-opacity {cargando ? 'opacity-70' : ''}" aria-busy={cargando}>
        <Cifras tablero={datos} />
        <div class="grid gap-px overflow-hidden rounded-lg border border-linea bg-linea @5xl:grid-cols-2">
          <Panel titulo="Demanda por día y hora" subtitulo="Ocupación media según la hora de salida" ayuda="Mira al menos las últimas 4 semanas. Mover salidas de las franjas claras a las oscuras sube la ocupación sin sumar buses." class="bg-papel p-5">
            <MapaDemanda demanda={datos.demanda} />
          </Panel>
          <Panel titulo="Rendimiento por ruta" subtitulo="Salidas que ya salieron en el periodo" ayuda="Saturada: ocupación de {porciento(OCUPACION_SATURADA)} o más (sumar frecuencia o un bus más grande). Baja: menos de {porciento(OCUPACION_BAJA)} (sobran salidas o hay que promoverla). Se juzga con 3 salidas o más." class="bg-papel p-5">
            <RendimientoRutas rutas={datos.rutas} />
          </Panel>
          <Panel titulo="Operación de hoy" subtitulo="{datos.operacionHoy.total} {datos.operacionHoy.total === 1 ? 'salida programada' : 'salidas programadas'} para hoy" class="bg-papel p-5">
            <OperacionHoy operacion={datos.operacionHoy} />
          </Panel>
          <Panel titulo="Saldo de agencias" subtitulo="Días de venta que cubre el saldo" ayuda="Saldo disponible dividido entre lo que la agencia vendió por día la última semana." class="bg-papel p-5">
            <CoberturaAgencias agencias={datos.agencias} {saldos} />
          </Panel>
        </div>
        <Alertas alertas={datos.alertas} destino={permitido} />
      </div>
    {:else if !error}
      <div class="flex flex-col gap-5" aria-label="Cargando el tablero">
        <div class="h-44 animate-pulse rounded-lg bg-realce"></div>
        <div class="grid gap-5 @5xl:grid-cols-2">
          {#each { length: 4 } as _, i (i)}<div class="h-64 animate-pulse rounded-lg bg-realce"></div>{/each}
        </div>
      </div>
    {/if}
  {/if}
</div>
