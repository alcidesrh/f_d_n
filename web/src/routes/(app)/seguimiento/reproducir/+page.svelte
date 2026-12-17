<!--
  Reproducir la trayectoria GPS de una salida (o de un teléfono de prueba).
  Se elige el día y una de sus salidas con lecturas guardadas; el mapa dibuja
  la ruta planificada en línea fina con sus estaciones, lo ya reproducido en
  raya y los huecos sin señal en gris, y el bus avanza con el reloj a la
  velocidad elegida. La barra lleva a cualquier momento. `?salida=` o
  `?dispositivo=&desde=` abren una. Espacio reproduce o pausa.
-->
<script lang="ts">
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { onMount, untrack } from 'svelte'
  import type { Map as MapaLibre, Marker } from 'maplibre-gl'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { colorEmpresa, colorTelefono, oscurecer } from '#lib/dominio/seguimiento/colores.ts'
  import { ORIGEN_COORDENADA, diaDe, diaIsoDe, horaDe, horaSegundosDe } from '#lib/dominio/seguimiento/formato.ts'
  import { DETENIDO_KMH, avanzar, enMarchaAcumulado, kmAcumulados, partirPorHuecos, posicionEn, promediosEn, recorridoHasta } from '#lib/dominio/seguimiento/reproduccion.ts'
  import type { PuntoGps, RespuestaTrayectorias, Trayectoria, TrayectoriaDeTelefono } from '#lib/dominio/seguimiento/types.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { BLANCO, GRIS_LUGAR, asegurarCapas, encuadrar, fijarDatos, globoAlPasar } from '#lib/mapa/capas.ts'
  import { aLngLat, coleccion, dentroDe, linea, lineas, punto, type LatLng } from '#lib/mapa/geo.ts'
  import { montarMapa } from '#lib/mapa/mapa.ts'
  import { maplibregl } from '#lib/mapa/maplibre.ts'
  import { borrarTrayectoria, borrarTrayectoriaDeTelefono, fetchTrayectoria, fetchTrayectoriaDeTelefono, fetchTrayectorias } from '#lib/seguimiento/api.ts'
  import { elementoBus, pintarBus } from '#lib/seguimiento/marcador.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion as seleccionClase } from '#lib/ui/estilos.ts'

  /** Lo que conserva la purga de lecturas en el servidor. */
  const DIAS_GUARDADAS = 90
  const VELOCIDADES = [10, 30, 60, 120, 300].map((id) => ({ id, nombre: `×${id}` }))
  const REDIBUJO_MS = 50

  type Clave = string
  const claveSalida = (id: number): Clave => `s:${id}`
  const claveTelefono = (dispositivo: string, desde: number): Clave => `t:${desde}:${dispositivo}`
  function deClave(clave: Clave): { salida: number } | { dispositivo: string; desde: number } {
    if (clave.startsWith('s:')) return { salida: Number(clave.slice(2)) }
    const [, desde = '', ...nombre] = clave.split(':')
    return { dispositivo: nombre.join(':'), desde: Number(desde) }
  }

  const hoy = diaIsoDe(Date.now() / 1000)
  let contenedor: HTMLElement
  let mapa: MapaLibre | null = null
  let marcador: Marker | null = null

  let dia = $state(hoy)
  let delDia = $state.raw<RespuestaTrayectorias | null>(null)
  let cargandoDia = $state(false)
  let elegida = $state<Clave | null>(null)
  let trayectoria = $state.raw<Trayectoria | null>(null)
  let telefono = $state.raw<TrayectoriaDeTelefono | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let t = $state(0)
  let reproduciendo = $state(false)
  let velocidad = $state(60)
  let seguir = $state(true)
  let maximizado = $state(false)
  let oscuro = $state(false)
  let borrando = $state(false)
  let confirmarBorrar = $state(false)

  let cargaDia = 0
  let cargaSalida = 0
  let ultimoDibujo = 0

  const puntos = $derived<PuntoGps[]>(trayectoria?.puntos ?? telefono?.puntos ?? [])
  const km = $derived(kmAcumulados(puntos))
  const kmTotal = $derived(km[km.length - 1] ?? 0)
  const inicio = $derived(puntos[0]?.[0] ?? 0)
  const fin = $derived(puntos[puntos.length - 1]?.[0] ?? 0)
  const posicion = $derived(posicionEn(puntos, km, t))
  const enMarcha = $derived(enMarchaAcumulado(puntos))
  const promedios = $derived(promediosEn(puntos, km, enMarcha, t))
  const progreso = $derived(fin > inicio ? (t - inicio) / (fin - inicio) : 0)
  const color = $derived(trayectoria ? colorEmpresa(trayectoria.empresaColor, oscuro) : colorTelefono(oscuro))
  const colorRaya = $derived(oscuro ? color : oscurecer(color, 0.35))
  const telefonosDelDia = $derived(delDia?.telefonos ?? [])
  const puedeBorrar = $derived(acceso.puede('salida.eliminar'))
  const kmh = (v: number | null) => (v === null ? 'sin dato' : `${v.toFixed(0)} km/h`)

  const opciones = $derived(
    [
      ...(delDia?.salidas ?? []).map((s) => ({ id: claveSalida(s.salidaId), t: s.partida, texto: `${horaDe(s.partida)}, ${s.origen} a ${s.destino}, bus ${s.bus} (${s.lecturas} lecturas)` })),
      ...telefonosDelDia.map((x) => ({ id: claveTelefono(x.dispositivo, x.desde), t: x.desde, texto: `${horaDe(x.desde)} a ${horaDe(x.hasta)}, teléfono de prueba ${x.dispositivo} (${x.lecturas} lecturas)` })),
    ].sort((a, b) => a.t - b.t),
  )

  /** Lo que pide la URL. */
  const claveDeRuta = $derived.by<Clave | null>(() => {
    const q = page.url.searchParams
    const id = Number(q.get('salida'))
    if (Number.isInteger(id) && id > 0) return claveSalida(id)
    const dispositivo = q.get('dispositivo') ?? ''
    const desde = Number(q.get('desde'))
    return dispositivo && Number.isInteger(desde) && desde > 0 ? claveTelefono(dispositivo, desde) : null
  })

  const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
  const mensaje = (e: unknown) => (e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver las salidas.' : textoDeError(e))

  async function cargarDia() {
    const mia = ++cargaDia
    cargandoDia = true
    try {
      const r = await fetchTrayectorias(dia)
      if (mia !== cargaDia) return
      delDia = r
      error = ''
    } catch (e) {
      if (mia === cargaDia) error = mensaje(e)
    } finally {
      if (mia === cargaDia) cargandoDia = false
    }
  }

  async function abrir(clave: Clave) {
    const mia = ++cargaSalida
    reproduciendo = false
    cargando = true
    elegida = clave
    try {
      const o = deClave(clave)
      const r = 'salida' in o ? { salida: await fetchTrayectoria(o.salida) } : { telefono: await fetchTrayectoriaDeTelefono(o.dispositivo, o.desde) }
      if (mia !== cargaSalida) return
      trayectoria = 'salida' in r ? (r.salida ?? null) : null
      telefono = 'telefono' in r ? (r.telefono ?? null) : null
      t = (trayectoria?.puntos ?? telefono?.puntos ?? [])[0]?.[0] ?? 0
      error = ''
      dibujarFijo()
      dibujarMovil(true)
      enfocar()
      const empieza = trayectoria?.partida ?? telefono?.desde
      if (empieza && diaIsoDe(empieza) !== dia) {
        dia = diaIsoDe(empieza)
        void cargarDia()
      }
    } catch (e) {
      if (mia === cargaSalida) error = mensaje(e)
    } finally {
      if (mia === cargaSalida) cargando = false
    }
  }

  function elegir(clave: string) {
    if (!clave) return cerrar()
    const o = deClave(clave)
    const q = 'salida' in o ? `?salida=${o.salida}` : `?dispositivo=${encodeURIComponent(o.dispositivo)}&desde=${o.desde}`
    elegida = clave
    void goto(`/seguimiento/reproducir${q}`, { replace: true })
    void abrir(clave)
  }

  function cerrar() {
    ++cargaSalida
    reproduciendo = false
    cargando = false
    trayectoria = null
    telefono = null
    elegida = null
    dibujarFijo()
    dibujarMovil(true)
    if (claveDeRuta) void goto('/seguimiento/reproducir', { replace: true })
  }

  function cambiarDia(valor: string) {
    if (!valor) return
    dia = valor
    void cargarDia()
  }

  async function borrar() {
    const clave = elegida
    if (!clave) return
    const o = deClave(clave)
    borrando = true
    try {
      const r = await ('salida' in o ? borrarTrayectoria(o.salida) : borrarTrayectoriaDeTelefono(o.dispositivo, o.desde))
      const d = delDia
      if (d && 'salida' in o) delDia = { ...d, salidas: d.salidas.filter((s) => s.salidaId !== o.salida), sinGps: d.sinGps + 1 }
      else if (d) delDia = { ...d, telefonos: (d.telefonos ?? []).filter((x) => claveTelefono(x.dispositivo, x.desde) !== clave) }
      confirmarBorrar = false
      cerrar()
      avisos.exito(`Trayectoria borrada: ${r.borradas} ${r.borradas === 1 ? 'lectura' : 'lecturas'}.`)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      borrando = false
    }
  }

  function prepararCapas(m: MapaLibre) {
    for (const id of ['rep-trazado', 'rep-estaciones', 'rep-huecos', 'rep-recorrido']) fijarDatos(m, id, coleccion([]))
    asegurarCapas(m, [
      { id: 'rep-trazado', type: 'line', source: 'rep-trazado', paint: { 'line-color': ['get', 'color'], 'line-width': 2, 'line-opacity': 0.45 } },
      { id: 'rep-estaciones', type: 'circle', source: 'rep-estaciones', paint: { 'circle-radius': 3, 'circle-color': ['case', ['get', 'exacta'], ['get', 'color'], BLANCO], 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2 } },
      { id: 'rep-huecos', type: 'line', source: 'rep-huecos', paint: { 'line-color': GRIS_LUGAR, 'line-width': 2, 'line-opacity': 0.8, 'line-dasharray': [1, 3] } },
      { id: 'rep-recorrido', type: 'line', source: 'rep-recorrido', paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-dasharray': [2, 2] } },
    ])
  }

  /** Ruta planificada, estaciones y huecos sin señal. Un teléfono no tiene ruta. */
  function dibujarFijo() {
    const m = mapa
    if (!m) return
    const tr = trayectoria
    fijarDatos(m, 'rep-trazado', lineas([tr ? linea(tr.trazado, { color }) : null]))
    fijarDatos(m, 'rep-estaciones', coleccion((tr?.estaciones ?? []).map((e) => punto([e.lat, e.lng], { color, exacta: e.origen === 'gps', nombre: e.nombre, nota: ORIGEN_COORDENADA[e.origen] ?? '' }))))
    const huecos = trayectoria || telefono ? partirPorHuecos(puntos).huecos : []
    fijarDatos(m, 'rep-huecos', lineas(huecos.map((h) => linea(h))))
  }

  /** Lo recorrido hasta `t` y el bus. */
  function dibujarMovil(forzar = false) {
    const m = mapa
    if (!m) return
    const p = posicion
    if (!p) {
      fijarDatos(m, 'rep-recorrido', coleccion([]))
      marcador?.remove()
      marcador = null
      return
    }
    const ya = performance.now()
    if (!forzar && ya - ultimoDibujo < REDIBUJO_MS) return
    ultimoDibujo = ya
    fijarDatos(m, 'rep-recorrido', lineas([linea(recorridoHasta(puntos, p), { color: colorRaya })]))
    if (!marcador) marcador = new maplibregl.Marker({ element: elementoBus('Bus en la reproducción') }).setLngLat(aLngLat([p.lat, p.lng])).addTo(m)
    else marcador.setLngLat(aLngLat([p.lat, p.lng]))
    pintarBus(marcador.getElement(), { color, rumbo: p.rumbo, activo: true, quieto: p.sinSenal || p.velocidadKmh < DETENIDO_KMH })
    if (seguir && reproduciendo && !dentroDe(m.getBounds().toArray() as [[number, number], [number, number]], [p.lat, p.lng], 0.15)) m.panTo(aLngLat([p.lat, p.lng]), { duration: 400 })
  }

  function enfocar(animar = true) {
    if (!mapa || (!trayectoria && !telefono)) return
    const todos: LatLng[] = [...puntos.map((p) => [p[1], p[2]] as LatLng), ...(trayectoria?.trazado ?? [])]
    encuadrar(mapa, todos, { margen: 30, maxZoom: trayectoria ? 12 : 15, animar })
  }

  function reproducir() {
    if (puntos.length === 0) return
    if (t >= fin) t = inicio
    reproduciendo = true
  }
  const alternar = () => (reproduciendo ? (reproduciendo = false) : reproducir())
  function alInicio() {
    t = inicio
    dibujarMovil(true)
  }

  function alternarMaximizado() {
    maximizado = !maximizado
    document.body.style.overflow = maximizado ? 'hidden' : ''
  }

  // Al reproducir, el redibujo va con el intervalo; al mover la barra en pausa, enseguida.
  $effect(() => {
    void t
    void reproduciendo
    untrack(() => dibujarMovil(!reproduciendo))
  })

  // Cambio de tema: colores nuevos.
  $effect(() => {
    void oscuro
    untrack(() => {
      dibujarFijo()
      dibujarMovil(true)
    })
  })

  // Lo que llega por la URL desde fuera (menú, historial).
  $effect(() => {
    const clave = claveDeRuta
    untrack(() => {
      if (clave === elegida) return
      if (!clave) cerrar()
      else void abrir(clave)
    })
  })

  onMount(() => {
    oscuro = document.documentElement.classList.contains('oscuro')
    const tema = new MutationObserver(() => (oscuro = document.documentElement.classList.contains('oscuro')))
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    const desmontar = montarMapa(contenedor, (m) => {
      mapa = m
      prepararCapas(m)
      globoAlPasar(m, 'rep-estaciones', (p) => `${escapar(String(p.nombre ?? ''))}${p.exacta ? '' : `<br><small>${escapar(String(p.nota ?? ''))}</small>`}`)
      dibujarFijo()
      dibujarMovil(true)
      enfocar(false)
    })

    let cuadro = 0
    let anterior = 0
    const siguiente = (ms: number) => {
      const dt = anterior ? (ms - anterior) / 1000 : 0
      anterior = ms
      if (reproduciendo) {
        t = avanzar(puntos, t, dt * velocidad)
        if (t >= fin) reproduciendo = false
      }
      cuadro = requestAnimationFrame(siguiente)
    }
    cuadro = requestAnimationFrame(siguiente)

    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && maximizado) return alternarMaximizado()
      const libre = e.target === document.body || (e.target instanceof Node && contenedor.contains(e.target))
      if (e.key === ' ' && libre && puntos.length > 0) {
        e.preventDefault()
        alternar()
      }
    }
    window.addEventListener('keydown', alTeclear)
    void cargarDia()

    return () => {
      cancelAnimationFrame(cuadro)
      tema.disconnect()
      window.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = ''
      marcador?.remove()
      marcador = null
      desmontar()
      mapa = null
    }
  })
</script>

<svelte:head><title>Reproducir trayectorias GPS</title></svelte:head>

<div class="@container flex flex-col gap-4 {maximizado ? 'fixed inset-0 z-50 overflow-auto bg-anden p-3' : 'px-4 py-5 md:px-6'}">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <a href="/seguimiento" class="text-sm text-tinta-2 hover:text-tinta">Buses en recorrido</a>
      <h1 class="letrero text-3xl font-bold">Reproducir trayectorias</h1>
    </div>
    <Boton variante="quieto" icono={maximizado ? 'fullscreen-exit' : 'fullscreen'} onclick={alternarMaximizado} aria-pressed={maximizado} aria-label={maximizado ? 'Salir de pantalla completa' : 'Ver el mapa en pantalla completa'} title={maximizado ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'} />
  </header>

  <section class="flex flex-col gap-2" aria-label="Qué reproducir">
    <div class="flex flex-wrap items-center gap-3">
      <label class="w-44">
        <span class="sr-only">Día</span>
        <input type="date" class="{control} h-9" max={hoy} value={dia} onchange={(e) => cambiarDia(e.currentTarget.value)} />
      </label>
      <label class="min-w-0 flex-1 basis-72 @xl:max-w-[34rem]">
        <span class="sr-only">{telefonosDelDia.length ? 'Salida o teléfono con GPS' : 'Salida con GPS'}</span>
        <select class="{seleccionClase} h-9" value={elegida ?? ''} disabled={!cargandoDia && opciones.length === 0} onchange={(e) => elegir(e.currentTarget.value)}>
          <option value="">{cargandoDia ? 'Buscando las salidas del día…' : opciones.length ? 'Elige una salida' : 'Ninguna salida con GPS este día'}</option>
          {#each opciones as o (o.id)}<option value={o.id}>{o.texto}</option>{/each}
        </select>
      </label>
    </div>
    {#if delDia}
      <p class="text-xs text-tinta-2">
        {delDia.salidas.length} {delDia.salidas.length === 1 ? 'salida' : 'salidas'} con GPS{#if delDia.sinGps > 0}, {delDia.sinGps} sin lecturas{/if}{#if telefonosDelDia.length}, {telefonosDelDia.length} {telefonosDelDia.length === 1 ? 'trayectoria' : 'trayectorias'} de teléfonos de prueba{/if}. Las lecturas se guardan {DIAS_GUARDADAS} días.
      </p>
    {/if}
  </section>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

  <div class="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_22rem] {maximizado ? 'min-h-0 flex-1' : ''}">
    <div class="flex min-w-0 flex-col gap-3">
      <div class="relative {maximizado ? 'min-h-72 flex-1' : ''}">
        <div bind:this={contenedor} class="w-full overflow-hidden rounded-lg border border-linea bg-realce {maximizado ? 'h-full min-h-72' : 'h-[clamp(22rem,58dvh,44rem)]'}" role="application" aria-label="Mapa de la trayectoria"></div>
        {#if (!trayectoria && !telefono) || puntos.length === 0}
          <p class="pointer-events-none absolute inset-x-4 top-1/2 mx-auto w-fit max-w-md -translate-y-1/2 rounded-md bg-papel/95 px-4 py-3 text-center text-sm shadow-lg">
            {#if cargando}Abriendo la trayectoria…{:else if trayectoria}Esta salida no tiene lecturas GPS guardadas.{:else if telefono}Esta trayectoria del teléfono no tiene lecturas.{:else}Elige un día y una salida para ver su recorrido.{/if}
          </p>
        {/if}
      </div>

      {#if puntos.length > 0}
        <div class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3" aria-label="Controles de la reproducción">
          <div class="flex items-center gap-2">
            <Boton variante="principal" icono={reproduciendo ? 'pause' : 'play-arrow'} onclick={alternar} aria-label={reproduciendo ? 'Pausar' : 'Reproducir'} />
            <Boton variante="quieto" icono="skip-previous" onclick={alInicio} aria-label="Volver al inicio" />
            <span class="letrero w-28 shrink-0 text-xl font-bold tabular-nums" aria-live="off">{horaSegundosDe(t)}</span>
            <input type="range" class="min-w-0 flex-1 accent-jade" min={inicio} max={fin} step={1} value={t} oninput={(e) => (t = Number(e.currentTarget.value))} aria-label="Momento de la trayectoria" aria-valuetext={horaSegundosDe(t)} />
          </div>
          <div class="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <Segmentado etiqueta="Velocidad de la reproducción" opciones={VELOCIDADES} valor={velocidad} onelegir={(v) => (velocidad = v)} />
            <Interruptor activo={seguir} oncambio={(v) => (seguir = v)}>Seguir al bus</Interruptor>
          </div>
        </div>
      {/if}
    </div>

    <aside class="flex min-h-0 flex-col gap-3 {maximizado ? 'overflow-y-auto' : ''}">
      {#if trayectoria || telefono}
        <article class="overflow-hidden rounded-lg bg-asfalto p-4 text-sobre-asfalto" aria-label={trayectoria ? 'La salida' : 'El teléfono'}>
          <div class="flex items-start justify-between gap-3">
            <div class="min-w-0">
              {#if trayectoria}
                <p class="text-xs opacity-75">{trayectoria.empresa}, {diaDe(trayectoria.partida)}, salió a las {horaDe(trayectoria.partida)}</p>
                <h2 class="mt-1 truncate text-lg font-semibold">{trayectoria.origen} a {trayectoria.destino}</h2>
              {:else if telefono}
                <p class="text-xs opacity-75">{diaDe(telefono.desde)}, de {horaDe(telefono.desde)} a {horaDe(telefono.hasta)}</p>
                <h2 class="mt-1 truncate text-lg font-semibold">Teléfono de prueba {telefono.dispositivo}</h2>
              {/if}
            </div>
            {#if posicion?.sinSenal}
              <span class="shrink-0 rounded-full bg-ambar-suave px-2 py-0.5 text-xs font-semibold text-ambar">Sin señal</span>
            {:else if puntos.length > 0}
              <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold {reproduciendo ? 'bg-jade-asfalto text-asfalto' : 'bg-white/10'}">{reproduciendo ? `×${velocidad}` : 'En pausa'}</span>
            {/if}
          </div>
          {#if puntos.length > 0}
            <div class="mt-3 h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Avance de la reproducción" aria-valuenow={Math.round(progreso * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div class="h-full rounded-full bg-jade-asfalto" style:width="{Math.round(progreso * 100)}%"></div>
            </div>
          {/if}
          <dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
            {#if posicion}
              <dt class="opacity-75">Velocidad</dt><dd class="tabular-nums">{posicion.velocidadKmh.toFixed(0)} km/h</dd>
              <dt class="opacity-75">Promedio</dt><dd class="tabular-nums">{kmh(promedios.desdeArranqueKmh)}; en marcha, {kmh(promedios.enMarchaKmh)}</dd>
              <dt class="opacity-75">Recorrido</dt><dd class="tabular-nums">{posicion.km.toFixed(1)} de {kmTotal.toFixed(1)} km</dd>
            {/if}
            <dt class="opacity-75">Lecturas</dt><dd class="tabular-nums">{puntos.length}{#if puntos.length > 0}, de {horaDe(inicio)} a {horaDe(fin)}{/if}</dd>
            {#if trayectoria}
              <dt class="opacity-75">Llegada</dt><dd>{trayectoria.llegadaProgramada ? `programada a las ${horaDe(trayectoria.llegadaProgramada)}` : 'sin hora programada'}</dd>
              <dt class="opacity-75">Bus</dt><dd>{trayectoria.bus}{trayectoria.placa ? `, placa ${trayectoria.placa}` : ''}</dd>
              <dt class="opacity-75">Piloto</dt><dd>{trayectoria.piloto ?? 'Sin asignar'}</dd>
              <dt class="opacity-75">Ruta</dt><dd>{trayectoria.rutaNombre}</dd>
            {/if}
          </dl>
        </article>
        {#if puedeBorrar && elegida}
          <Boton variante="peligro" tam="sm" icono="delete-outline" class="self-start" onclick={() => (confirmarBorrar = true)}>Borrar esta trayectoria</Boton>
        {/if}
      {/if}
      <p class="text-xs text-tinta-2">
        {#if telefono}
          El recorrido sale de las lecturas del teléfono de prueba. Más de 5 minutos sin lecturas, o detenido, cierra una trayectoria; la lectura siguiente empieza otra.
        {:else}
          El recorrido sale de las lecturas del GPS del bus, desde media hora antes de su salida hasta unas horas después de su llegada programada. La raya de color es lo ya reproducido; la gris punteada, un tramo de más de 5 minutos sin señal; la línea fina, la ruta planificada.
        {/if}
      </p>
      {#if puntos.length > 0}
        <p class="text-xs text-tinta-2">El promedio divide lo recorrido desde que arrancó entre el tiempo que pasó, con las paradas. El de en marcha no cuenta lo detenido (menos de {DETENIDO_KMH} km/h) ni los tramos sin señal.</p>
      {/if}
    </aside>
  </div>
</div>

{#if confirmarBorrar}
  <Confirmar titulo="¿Borrar esta trayectoria?" accion="Borrar" variante="peligro" ocupado={borrando} onaceptar={borrar} oncerrar={() => (confirmarBorrar = false)}>
    Se borran del servidor las lecturas GPS de {trayectoria ? `la salida de las ${horaDe(trayectoria.partida)}, ${trayectoria.origen} a ${trayectoria.destino}` : telefono ? `el teléfono de prueba ${telefono.dispositivo}` : 'esta trayectoria'}{trayectoria ? '. La salida se queda' : ''}. No se puede deshacer.
  </Confirmar>
{/if}
