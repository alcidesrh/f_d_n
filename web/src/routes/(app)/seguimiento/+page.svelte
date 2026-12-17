<!--
  Buses en recorrido, en el mapa. Sin GPS, la posición se infiere del horario
  (distancia, hora y velocidad media) y el navegador mueve los buses cada
  segundo; la lista se consulta cada 30 s. Un bus con lectura GPS se pinta tal
  cual la manda el servidor y deja su estela. Por defecto, solo los que envían GPS.
  Filtros: empresa (sus colores son la leyenda) y salida, que enfoca su bus.
  Los teléfonos de prueba (solo para quien ve todas las empresas) van aparte.
-->
<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import type { LineLayerSpecification, Map as MapaLibre, Marker } from 'maplibre-gl'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { estilosPorRuta, posicionEnArco, trazadoArqueado } from '#lib/dominio/seguimiento/arco.ts'
  import { colorEmpresa, colorTelefono } from '#lib/dominio/seguimiento/colores.ts'
  import { FILTRO_VACIO, filtrarBuses, filtroVigente, salidasDisponibles } from '#lib/dominio/seguimiento/filtro.ts'
  import { ETIQUETA_ESTADO, ORIGEN_COORDENADA, duracion, horaDe } from '#lib/dominio/seguimiento/formato.ts'
  import { etiquetaAtraso, puntualidad, type Llegadas, type Puntualidad } from '#lib/dominio/seguimiento/llegadas.ts'
  import { posicionEn, proximaParada } from '#lib/dominio/seguimiento/posicion.ts'
  import type { BusEnRecorrido, FiltroSeguimiento, PosicionEstimada, RespuestaSeguimiento, TelefonoEnVivo } from '#lib/dominio/seguimiento/types.ts'
  import { BLANCO, Etiquetas, asegurarCapas, encuadrar, fijarDatos, globoAlPasar } from '#lib/mapa/capas.ts'
  import { aLngLat, coleccion, linea, lineas, punto, type LatLng } from '#lib/mapa/geo.ts'
  import { GUATEMALA, altoDelMapa, vistaDeCaja } from '#lib/mapa/encuadre.ts'
  import { montarMapa } from '#lib/mapa/mapa.ts'
  import { maplibregl } from '#lib/mapa/maplibre.ts'
  import { fetchBusesEnRecorrido, fetchLlegadas } from '#lib/seguimiento/api.ts'
  import { elementoBus, pintarBus } from '#lib/seguimiento/marcador.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { seleccion as seleccionClase } from '#lib/ui/estilos.ts'

  const REFRESCO_MS = 30_000
  const ANIMACION_MS = 1_000
  /** Raya de rutas y estelas (MapLibre la mide en anchos de línea); la corrida alterna guiones donde dos rutas comparten tramo. */
  const RAYA = [2, 2]
  const RAYA_CORRIDA = [0, 2, 2, 0]
  const TONO_ATRASO: Record<Puntualidad, string> = { a_tiempo: 'bg-jade-suave text-jade', atrasado: 'bg-ambar-suave text-ambar', adelantado: 'bg-canal-estacion-suave text-canal-estacion', sin_dato: 'bg-realce text-tinta-2' }

  let contenedor: HTMLElement
  let marco: HTMLElement
  let mapa: MapaLibre | null = null
  let etiquetas: Etiquetas | null = null

  let datos = $state<RespuestaSeguimiento | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let actualizado = $state<number | null>(null)
  let filtro = $state<FiltroSeguimiento>({ ...FILTRO_VACIO })
  let elegidoId = $state<number | null>(null)
  let ahora = $state(Math.floor(Date.now() / 1000))
  let estimadas = $state.raw(new Map<number, PosicionEstimada>())
  let llegadas = $state.raw<Llegadas | null>(null)
  let maximizado = $state(false)
  let altoMapa = $state<number | null>(null)
  /** El mapa sigue mostrando el país entero: al cambiar de tamaño se vuelve a encajar. */
  let vistaPais = true
  let nombres = $state(false)
  let oscuro = $state(false)

  let desfaseMs = 0
  let carga = 0
  const marcadores = new Map<number, Marker>()
  const marcadoresTelefono = new Map<string, Marker>()
  /** Lecturas GPS de cada salida desde que se abrió la página (o desde «Actualizar»). */
  const trayectorias = new Map<number, { instante: number; puntos: LatLng[] }>()
  const estelas = new Map<string, { desde: number; instante: number; puntos: LatLng[] }>()

  const buses = $derived(datos?.buses ?? [])
  const estilos = $derived(estilosPorRuta(buses.map((b) => b.ruta)))
  const arcoDe = (b: BusEnRecorrido) => estilos.get(b.ruta)?.k ?? 0
  const visibles = $derived(filtrarBuses(buses, filtro))
  const telefonos = $derived<TelefonoEnVivo[]>(datos?.telefonos ?? [])
  const hayFiltro = $derived(filtro.empresaId !== null || filtro.salidaId !== null)
  /** Los que «Solo con GPS» deja fuera. */
  const simulados = $derived(filtrarBuses(buses, { ...filtro, salidaId: null, soloGps: false }).length - filtrarBuses(buses, { ...filtro, salidaId: null }).length)
  const opcionesSalida = $derived(salidasDisponibles(buses, filtro.empresaId, filtro.soloGps))
  const elegido = $derived(visibles.find((b) => b.salidaId === elegidoId) ?? null)
  const elegidoPos = $derived(elegido ? (estimadas.get(elegido.salidaId) ?? null) : null)
  const elegidoProxima = $derived(elegido ? proximaParada(elegido, ahora) : null)
  // Bajo el mapa: con un bus elegido, su ficha a la izquierda y las listas a la derecha.
  const lado = $derived(!maximizado && elegido ? '@4xl:col-start-2' : '')
  const lista = $derived(maximizado ? 'flex flex-col gap-1.5' : `grid gap-1.5 ${elegido ? '@6xl:grid-cols-2' : '@2xl:grid-cols-2 @6xl:grid-cols-3'}`)
  const color = (rampa: string) => colorEmpresa(rampa, oscuro)
  const conteo = $derived(`${visibles.length} ${visibles.length === 1 ? 'bus' : 'buses'} ${filtro.soloGps ? 'con GPS' : 'en recorrido'}`)

  const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

  function prepararCapas(m: MapaLibre) {
    for (const id of ['seg-rutas', 'seg-estaciones', 'seg-trayectorias', 'seg-telefonos']) fijarDatos(m, id, coleccion([]))
    const raya: LineLayerSpecification['paint'] = { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.9, 'line-dasharray': RAYA }
    asegurarCapas(m, [
      { id: 'seg-rutas', type: 'line', source: 'seg-rutas', filter: ['==', ['get', 'fase'], 0], paint: { ...raya, 'line-opacity': 0.85 } },
      { id: 'seg-rutas-corridas', type: 'line', source: 'seg-rutas', filter: ['!=', ['get', 'fase'], 0], paint: { ...raya, 'line-opacity': 0.85, 'line-dasharray': RAYA_CORRIDA } },
      { id: 'seg-estaciones', type: 'circle', source: 'seg-estaciones', paint: { 'circle-radius': 3, 'circle-color': ['case', ['get', 'exacta'], ['get', 'color'], BLANCO], 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2 } },
      { id: 'seg-trayectorias', type: 'line', source: 'seg-trayectorias', paint: raya },
      { id: 'seg-telefonos', type: 'line', source: 'seg-telefonos', paint: raya },
    ])
  }

  function sumarLectura(t: { instante: number; puntos: LatLng[] }, lat: number, lng: number, instante: number) {
    if (instante === t.instante) return
    t.instante = instante
    const ultimo = t.puntos[t.puntos.length - 1]
    if (!ultimo || ultimo[0] !== lat || ultimo[1] !== lng) t.puntos.push([lat, lng])
  }

  function registrarLecturas(r: RespuestaSeguimiento) {
    const vigentes = new Set<number>()
    for (const b of r.buses) {
      if (b.posicion.fuente !== 'gps') continue
      vigentes.add(b.salidaId)
      const t = trayectorias.get(b.salidaId) ?? { instante: -1, puntos: [] }
      trayectorias.set(b.salidaId, t)
      sumarLectura(t, b.posicion.lat, b.posicion.lng, b.posicion.instante)
    }
    for (const id of trayectorias.keys()) if (!vigentes.has(id)) trayectorias.delete(id)
    const lista = r.telefonos ?? []
    for (const x of lista) {
      let e = estelas.get(x.dispositivo)
      if (!e || e.desde !== x.desde) estelas.set(x.dispositivo, (e = { desde: x.desde, instante: -1, puntos: [] }))
      sumarLectura(e, x.posicion.lat, x.posicion.lng, x.posicion.instante)
    }
    const dispositivos = new Set(lista.map((x) => x.dispositivo))
    for (const d of estelas.keys()) if (!dispositivos.has(d)) estelas.delete(d)
  }

  function dibujarRutas() {
    const m = mapa
    if (!m) return
    const vistas = new Set<string>()
    const rutas: ReturnType<typeof linea>[] = []
    const estaciones: ReturnType<typeof punto>[] = []
    const chips = new Map<string, { clave: string; en: LatLng; texto: string }>()
    // Con «Solo con GPS» se ven los buses y su estela, no la ruta planificada.
    const lista = filtro.soloGps ? [] : elegido ? [elegido] : visibles
    for (const b of lista) {
      if (vistas.has(b.ruta)) continue
      vistas.add(b.ruta)
      const c = color(b.empresaColor)
      const estilo = estilos.get(b.ruta)
      rutas.push(linea(trazadoArqueado(b.trazado, estilo?.k ?? 0), { color: c, fase: estilo?.fase ?? 0 }))
      for (const e of b.estaciones) {
        estaciones.push(punto([e.lat, e.lng], { color: c, exacta: e.origen === 'gps', nombre: e.nombre, nota: ORIGEN_COORDENADA[e.origen] ?? '' }))
        const clave = `${e.nombre}|${e.lat}|${e.lng}`
        if (nombres && !chips.has(clave)) chips.set(clave, { clave, en: [e.lat, e.lng], texto: e.nombre })
      }
    }
    fijarDatos(m, 'seg-rutas', lineas(rutas))
    fijarDatos(m, 'seg-estaciones', coleccion(estaciones))
    etiquetas?.fijar([...chips.values()])
  }

  function dibujarTrayectorias() {
    if (!mapa) return
    const lista = filtro.soloGps ? visibles.map((b) => linea(trayectorias.get(b.salidaId)?.puntos ?? [], { color: color(b.empresaColor) })) : []
    fijarDatos(mapa, 'seg-trayectorias', lineas(lista))
  }

  function dibujarTelefonos() {
    const m = mapa
    if (!m) return
    const tono = colorTelefono(oscuro)
    fijarDatos(m, 'seg-telefonos', lineas(telefonos.map((x) => linea(estelas.get(x.dispositivo)?.puntos ?? [], { color: tono }))))
    const vigentes = new Set(telefonos.map((x) => x.dispositivo))
    for (const [d, marca] of marcadoresTelefono) {
      if (vigentes.has(d)) continue
      marca.remove()
      marcadoresTelefono.delete(d)
    }
    for (const x of telefonos) {
      let marca = marcadoresTelefono.get(x.dispositivo)
      if (!marca) {
        const el = elementoBus(`Teléfono de prueba ${x.dispositivo}`)
        el.addEventListener('click', (e) => {
          e.stopPropagation()
          const actual = telefonos.find((t) => t.dispositivo === x.dispositivo)
          if (actual) enfocarTelefono(actual)
        })
        marca = new maplibregl.Marker({ element: el }).setLngLat(aLngLat([x.posicion.lat, x.posicion.lng])).addTo(m)
        marcadoresTelefono.set(x.dispositivo, marca)
      } else marca.setLngLat(aLngLat([x.posicion.lat, x.posicion.lng]))
      const el = marca.getElement()
      pintarBus(el, { color: tono, rumbo: x.posicion.rumbo, quieto: x.posicion.estado !== 'en_ruta' })
      el.style.zIndex = '3'
    }
  }

  function enfocarTelefono(x: TelefonoEnVivo) {
    vistaPais = false
    if (mapa) mapa.flyTo({ center: aLngLat([x.posicion.lat, x.posicion.lng]), zoom: Math.max(mapa.getZoom(), 14), duration: 600 })
  }

  const pintar = (el: HTMLElement, b: BusEnRecorrido, p: PosicionEstimada, activo: boolean) => pintarBus(el, { color: color(b.empresaColor), rumbo: p.rumbo, activo, quieto: p.estado !== 'en_ruta' })

  function sincronizarBuses() {
    const m = mapa
    if (!m) return
    const ids = new Set(visibles.map((b) => b.salidaId))
    for (const [id, marca] of marcadores) {
      if (ids.has(id)) continue
      marca.remove()
      marcadores.delete(id)
    }
    for (const b of visibles) {
      if (marcadores.has(b.salidaId)) continue
      const p = estimadas.get(b.salidaId) ?? posicionEn(b, ahora)
      const el = elementoBus(`${b.origen} a ${b.destino}, ${b.empresa}`)
      el.addEventListener('click', (e) => {
        e.stopPropagation()
        elegir(b.salidaId, false)
      })
      pintar(el, b, p, false)
      marcadores.set(b.salidaId, new maplibregl.Marker({ element: el }).setLngLat(aLngLat(posicionEnArco(b, p, arcoDe(b)))).addTo(m))
    }
  }

  /** Recalcula con el reloj la posición de cada bus y mueve su marcador. */
  function animar() {
    ahora = Math.floor((Date.now() + desfaseMs) / 1000)
    const nuevas = new Map<number, PosicionEstimada>()
    for (const b of visibles) {
      const p = posicionEn(b, ahora)
      nuevas.set(b.salidaId, p)
      const marca = marcadores.get(b.salidaId)
      if (marca) {
        marca.setLngLat(aLngLat(posicionEnArco(b, p, arcoDe(b))))
        pintar(marca.getElement(), b, p, b.salidaId === elegidoId)
      }
    }
    estimadas = nuevas
  }

  function refrescarVista() {
    dibujarRutas()
    dibujarTrayectorias()
    sincronizarBuses()
    animar()
  }

  function enfocar(lista: BusEnRecorrido[], animado = true) {
    if (!mapa) return
    vistaPais = false
    if (lista.length === 0) {
      const tel = telefonos.flatMap((x) => [[x.posicion.lat, x.posicion.lng] as LatLng, ...(estelas.get(x.dispositivo)?.puntos ?? [])])
      encuadrar(mapa, tel, { margen: 40, maxZoom: 14, animar: animado })
      return
    }
    const puntos = filtro.soloGps ? lista.map((b) => [b.posicion.lat, b.posicion.lng] as LatLng).concat(lista.flatMap((b) => trayectorias.get(b.salidaId)?.puntos ?? [])) : lista.flatMap((b) => b.trazado)
    encuadrar(mapa, puntos, { margen: 40, maxZoom: 10, animar: animado })
  }

  function elegir(id: number | null, centrar: boolean) {
    elegidoId = id === elegidoId && centrar ? null : id
    refrescarVista()
    const b = elegido
    const p = b ? estimadas.get(b.salidaId) : null
    if (!centrar || !b || !p || !mapa) return
    vistaPais = false
    mapa.flyTo({ center: aLngLat(posicionEnArco(b, p, arcoDe(b))), zoom: Math.max(mapa.getZoom(), 8), duration: 600 })
  }

  function alternarEmpresa(id: number) {
    filtro = { ...filtro, empresaId: filtro.empresaId === id ? null : id, salidaId: null }
    elegidoId = null
    refrescarVista()
    enfocar(visibles)
  }

  function cambiarFuente(soloGps: boolean) {
    filtro = filtroVigente(buses, { ...filtro, soloGps })
    if (!visibles.some((b) => b.salidaId === elegidoId)) elegidoId = null
    refrescarVista()
    enfocar(visibles)
  }

  function cambiarSalida(valor: string) {
    const id = valor ? Number(valor) : null
    filtro = { ...filtro, salidaId: id }
    elegidoId = id
    refrescarVista()
    enfocar(visibles)
  }

  async function cargarLlegadas() {
    const id = elegidoId
    if (id === null) return void (llegadas = null)
    try {
      const r = await fetchLlegadas(id, true)
      if (id === elegidoId) llegadas = r
    } catch {
      if (id === elegidoId) llegadas = null
    }
  }

  async function cargar(silencioso: boolean) {
    const mia = ++carga
    cargando = !silencioso
    try {
      const r = await fetchBusesEnRecorrido(silencioso)
      if (mia !== carga) return
      registrarLecturas(r)
      datos = r
      desfaseMs = r.generado * 1000 - Date.now()
      actualizado = r.generado
      error = ''
      filtro = filtroVigente(r.buses, filtro)
      if (elegidoId !== null && !r.buses.some((b) => b.salidaId === elegidoId)) elegidoId = null
      refrescarVista()
      dibujarTelefonos()
      void cargarLlegadas()
    } catch (e) {
      if (mia !== carga) return
      error = e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver las salidas.' : textoDeError(e)
    } finally {
      if (mia === carga) cargando = false
    }
  }

  /** «Actualizar»: las estelas vuelven a empezar desde la lectura que llega. */
  function actualizar() {
    trayectorias.clear()
    estelas.clear()
    dibujarTrayectorias()
    dibujarTelefonos()
    void cargar(false)
  }

  const MARGEN_PAIS = 16
  const ALTO_MINIMO = 352

  /** El alto sale del ancho: el país entero, sin pasar de lo que cabe en la ventana bajo la cabecera. */
  function medirAlto() {
    if (maximizado || !marco) return
    const maximo = Math.max(ALTO_MINIMO, window.innerHeight - 112)
    altoMapa = altoDelMapa(marco.clientWidth, GUATEMALA, { margen: MARGEN_PAIS, minimo: ALTO_MINIMO, maximo })
  }

  /** Centro y zoom con los que el país cabe entero en el mapa tal como mide ahora. */
  const vistaInicial = () => vistaDeCaja(contenedor.clientWidth, contenedor.clientHeight, GUATEMALA, MARGEN_PAIS)

  function reencajar() {
    medirAlto()
    requestAnimationFrame(() => {
      if (!mapa || !vistaPais) return
      mapa.resize()
      const v = vistaInicial()
      mapa.jumpTo({ center: v.centro, zoom: v.zoom })
    })
  }

  function alternarMaximizado() {
    maximizado = !maximizado
    document.body.style.overflow = maximizado ? 'hidden' : ''
  }

  // El bus elegido trae sus horas por parada.
  $effect(() => {
    void elegidoId
    untrack(() => {
      llegadas = null
      void cargarLlegadas()
    })
  })

  // Nombres o tema: se redibuja con los colores y chips nuevos.
  $effect(() => {
    void nombres
    void oscuro
    untrack(() => {
      refrescarVista()
      dibujarTelefonos()
    })
  })

  onMount(() => {
    medirAlto()
    const tamano = new ResizeObserver(reencajar)
    tamano.observe(marco)
    window.addEventListener('resize', reencajar)
    oscuro = document.documentElement.classList.contains('oscuro')
    const tema = new MutationObserver(() => (oscuro = document.documentElement.classList.contains('oscuro')))
    tema.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

    const desmontar = montarMapa(contenedor, (m) => {
      mapa = m
      etiquetas = new Etiquetas(m)
      prepararCapas(m)
      globoAlPasar(m, 'seg-estaciones', (p) => (nombres ? null : `${escapar(String(p.nombre ?? ''))}${p.exacta ? '' : `<br><small>${escapar(String(p.nota ?? ''))}</small>`}`))
      m.on('movestart', (e) => {
        if (e.originalEvent) vistaPais = false
      })
      refrescarVista()
      dibujarTelefonos()
    }, { vista: vistaInicial })

    const visible = () => document.visibilityState === 'visible'
    let ultima = Date.now()
    const consultar = () => {
      if (!visible()) return
      ultima = Date.now()
      void cargar(true)
    }
    const alVolver = () => {
      if (!visible()) return
      animar()
      if (Date.now() - ultima >= REFRESCO_MS) consultar()
    }
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && maximizado) alternarMaximizado()
    }
    window.addEventListener('keydown', alTeclear)
    document.addEventListener('visibilitychange', alVolver)
    void cargar(false)
    const consulta = setInterval(consultar, REFRESCO_MS)
    const animacion = setInterval(() => visible() && animar(), ANIMACION_MS)

    return () => {
      clearInterval(consulta)
      clearInterval(animacion)
      tamano.disconnect()
      window.removeEventListener('resize', reencajar)
      tema.disconnect()
      window.removeEventListener('keydown', alTeclear)
      document.removeEventListener('visibilitychange', alVolver)
      document.body.style.overflow = ''
      for (const marca of [...marcadores.values(), ...marcadoresTelefono.values()]) marca.remove()
      marcadores.clear()
      marcadoresTelefono.clear()
      desmontar()
      mapa = null
    }
  })
</script>

<svelte:head><title>Buses en recorrido</title></svelte:head>

<div class="@container flex flex-col gap-4 {maximizado ? 'fixed inset-0 z-50 overflow-auto bg-anden p-3' : 'px-4 py-5 md:px-6'}">
  <header class="flex flex-wrap items-end justify-between gap-3">
    <div>
      <h1 class="letrero text-3xl font-bold">Buses en recorrido</h1>
      <p class="mt-1 flex items-center gap-2 text-sm text-tinta-2" aria-live="polite">
        <span class="inline-block size-2 rounded-full {error ? 'bg-rojo' : 'bg-jade'}" aria-hidden="true"></span>
        {#if actualizado}{conteo}, al día a las {horaDe(actualizado)}{:else}Buscando los buses…{/if}
      </p>
    </div>
    <div class="flex items-center gap-1">
      <Boton variante="quieto" icono="refresh" ocupado={cargando} onclick={actualizar} aria-label="Actualizar ahora" title="Actualizar ahora" />
      <Boton variante="quieto" icono={maximizado ? 'fullscreen-exit' : 'fullscreen'} onclick={alternarMaximizado} aria-pressed={maximizado} aria-label={maximizado ? 'Salir de pantalla completa' : 'Ver el mapa en pantalla completa'} title={maximizado ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'} />
    </div>
  </header>

  <section class="flex flex-wrap items-center gap-x-5 gap-y-3" aria-label="Filtros">
    <label class="flex w-full min-w-0 items-center gap-2 @xl:w-[26rem]">
      <span class="sr-only">Salida</span>
      <select class="{seleccionClase} h-9" value={filtro.salidaId ?? ''} disabled={opcionesSalida.length === 0} onchange={(e) => cambiarSalida(e.currentTarget.value)}>
        <option value="">Todas las salidas</option>
        {#each opcionesSalida as b (b.salidaId)}<option value={b.salidaId}>{horaDe(b.partida)}, {b.origen} a {b.destino}, bus {b.bus}</option>{/each}
      </select>
    </label>
    {#if (datos?.empresas.length ?? 0) > 1}
      <div class="flex flex-wrap items-center gap-1.5" role="group" aria-label="Empresa">
        {#each datos?.empresas ?? [] as e (e.id)}
          {@const activa = filtro.empresaId === e.id}
          <button type="button" class="inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors {activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta hover:bg-realce'}" aria-pressed={activa} onclick={() => alternarEmpresa(e.id)}>
            <span class="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-papel" style:background={color(e.color)} aria-hidden="true"></span>
            {e.nombre}
          </button>
        {/each}
      </div>
    {/if}
    <div class="flex flex-wrap items-center gap-x-5 gap-y-2">
      <Interruptor activo={filtro.soloGps} oncambio={cambiarFuente}>Solo con GPS</Interruptor>
      <Interruptor activo={nombres} oncambio={(v) => (nombres = v)}>Nombres de las estaciones</Interruptor>
    </div>
  </section>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
  {:else if datos && datos.sinTrazado > 0}
    <p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar">{datos.sinTrazado} {datos.sinTrazado === 1 ? 'salida no aparece' : 'salidas no aparecen'} en el mapa porque las estaciones de su ruta no tienen ubicación.</p>
  {/if}

  <!-- El mapa ocupa todo el ancho; la lista va debajo (a un lado solo en pantalla completa). -->
  <div class="grid grid-cols-1 gap-4 {maximizado ? 'min-h-0 flex-1 grid-rows-[minmax(18rem,1fr)_auto] @4xl:grid-cols-[minmax(0,1fr)_22rem] @4xl:grid-rows-1' : ''}">
    <div bind:this={marco} class="relative min-h-0">
      <div bind:this={contenedor} class="w-full overflow-hidden rounded-lg border border-linea bg-realce {maximizado ? 'h-full min-h-72' : ''}" style:height={maximizado ? null : altoMapa ? `${altoMapa}px` : 'clamp(22rem,62dvh,46rem)'} role="application" aria-label="Mapa de buses en recorrido"></div>
      {#if datos && !cargando && visibles.length === 0 && telefonos.length === 0}
        <p class="pointer-events-none absolute inset-x-4 top-1/2 mx-auto w-fit max-w-md -translate-y-1/2 rounded-md bg-papel/95 px-4 py-3 text-center text-sm shadow-lg">
          {filtro.soloGps ? 'Ningún bus está enviando GPS' : 'No hay buses en recorrido'}{hayFiltro ? ' con este filtro' : ' en este momento'}.
          {#if filtro.soloGps && simulados > 0}Apaga «Solo con GPS» para ver {simulados === 1 ? 'el que va' : `los ${simulados} que van`} sin GPS.{/if}
        </p>
      {/if}
    </div>

    <aside class={maximizado ? 'flex min-h-0 flex-col gap-3 overflow-y-auto' : `grid items-start gap-3 ${elegido ? '@4xl:grid-cols-[24rem_minmax(0,1fr)]' : ''}`}>
      {#if elegido}
        {@const p = elegidoPos}
        <article class="overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto {maximizado ? '' : '@4xl:row-span-4'}" aria-label="El bus elegido">
          <div class="flex flex-col gap-3 p-4">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <p class="flex items-center gap-1.5 text-xs opacity-75">
                  <span class="inline-block size-2 rounded-full" style:background={colorEmpresa(elegido.empresaColor, true)} aria-hidden="true"></span>
                  {elegido.empresa}, salió a las {horaDe(elegido.partida)}
                </p>
                <h2 class="mt-1 truncate text-lg font-semibold">{elegido.origen} a {elegido.destino}</h2>
              </div>
              <span class="shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold {elegido.posicion.fuente === 'gps' ? 'bg-jade-asfalto text-asfalto' : 'bg-white/10'}">{elegido.posicion.fuente === 'gps' ? 'GPS' : 'Simulado'}</span>
            </div>
            <div>
              <p class="text-xs opacity-75">Llega a las</p>
              <p class="letrero text-4xl leading-none font-bold tabular-nums">{horaDe(elegido.llegadaEstimada)}</p>
            </div>
            <div class="h-1.5 overflow-hidden rounded-full bg-white/10" role="progressbar" aria-label="Recorrido hecho" aria-valuenow={Math.round((p?.progreso ?? 0) * 100)} aria-valuemin={0} aria-valuemax={100}>
              <div class="h-full rounded-full bg-jade-asfalto transition-[width] mov-700" style:width="{Math.round((p?.progreso ?? 0) * 100)}%"></div>
            </div>
            <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
              <dt class="opacity-75">Estado</dt><dd>{ETIQUETA_ESTADO[p?.estado ?? 'en_ruta']}</dd>
              <dt class="opacity-75">Recorrido</dt><dd class="tabular-nums">{(p?.km ?? 0).toFixed(0)} de {elegido.kilometros.toFixed(0)} km</dd>
              <dt class="opacity-75">Velocidad</dt><dd class="tabular-nums">{(p?.velocidadKmh ?? 0).toFixed(0)} km/h</dd>
              <dt class="opacity-75">Próxima</dt><dd>{elegidoProxima ? `${elegidoProxima.nombre}, ${horaDe(elegidoProxima.llegada)} (${duracion(elegidoProxima.llegada - ahora)})` : 'Ninguna'}</dd>
              <dt class="opacity-75">Bus</dt><dd>{elegido.bus}{elegido.placa ? `, placa ${elegido.placa}` : ''}</dd>
              <dt class="opacity-75">Piloto</dt><dd>{elegido.piloto ?? 'Sin asignar'}</dd>
              <dt class="opacity-75">Ruta</dt><dd>{elegido.rutaNombre}</dd>
            </dl>
            {#if !elegido.marcadaIniciada}
              <p class="text-xs opacity-75">En el sistema figura como {elegido.estadoSistema}; se da por salida por su hora y sus boletos vendidos.</p>
            {/if}
            {#if elegido.posicion.fuente === 'gps'}
              <a href="/seguimiento/reproducir?salida={elegido.salidaId}" class="inline-flex items-center gap-1.5 self-start text-sm font-semibold text-jade-asfalto hover:underline"><Icono nombre="replay" tam={18} />Ver lo recorrido</a>
            {/if}
          </div>
          {#if llegadas}
            <section class="border-t border-white/10 bg-black/15 p-4" aria-label="Llegada a cada parada">
              <div class="mb-2 flex items-center justify-between gap-2">
                <h3 class="text-sm font-semibold">Paradas</h3>
                <span class="rounded-full px-2 py-0.5 text-xs font-semibold {TONO_ATRASO[puntualidad(llegadas.atrasoMinutos)]}">{etiquetaAtraso(llegadas.atrasoMinutos)}</span>
              </div>
              <ol class="flex flex-col gap-1 text-sm">
                {#each llegadas.paradas as parada (parada.enclave)}
                  <li class="flex items-baseline justify-between gap-3 {parada.paso ? 'opacity-50' : ''}">
                    <span class="min-w-0 truncate">{parada.nombre}</span>
                    <span class="shrink-0 tabular-nums">
                      {#if parada.paso}ya pasó{:else if parada.estimada !== null}{#if parada.programada !== null && Math.abs(parada.estimada - parada.programada) >= 300}<s class="mr-1.5 opacity-60">{horaDe(parada.programada)}</s>{/if}{horaDe(parada.estimada)}{:else}sin hora{/if}
                    </span>
                  </li>
                {/each}
              </ol>
            </section>
          {/if}
        </article>
      {/if}

      {#if telefonos.length}
        <ul class="{lista} {lado}" aria-label="Teléfonos de prueba">
          {#each telefonos as x (x.dispositivo)}
            <li class="flex items-center gap-1">
              <button type="button" class="flex min-w-0 flex-1 items-center gap-2.5 rounded-md border border-dashed border-linea-2 p-2.5 text-left text-sm hover:bg-realce" onclick={() => enfocarTelefono(x)}>
                <span class="inline-block size-3 shrink-0 rounded-full" style:background={colorTelefono(oscuro)} aria-hidden="true"></span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">Teléfono de prueba {x.dispositivo}</span>
                  <span class="block truncate text-xs text-tinta-2">{x.posicion.velocidadKmh.toFixed(0)} km/h, lectura de las {horaDe(x.posicion.instante)}</span>
                </span>
              </button>
              <a href="/seguimiento/reproducir?dispositivo={encodeURIComponent(x.dispositivo)}&desde={x.desde}" class="grid size-10 shrink-0 place-items-center rounded-md text-jade hover:bg-realce" aria-label="Ver lo recorrido por el teléfono {x.dispositivo}" title="Ver lo recorrido"><Icono nombre="replay" /></a>
            </li>
          {/each}
        </ul>
      {/if}

      {#if visibles.length}
        <ul class="{lista} {lado}" aria-label="Buses en recorrido">
          {#each visibles as b (b.salidaId)}
            {@const activo = b.salidaId === elegidoId}
            <li>
              <button type="button" class="flex w-full items-center gap-2.5 rounded-md border p-2.5 text-left text-sm transition-colors {activo ? 'border-jade bg-jade-suave' : 'border-linea bg-papel hover:bg-realce'}" aria-pressed={activo} onclick={() => elegir(b.salidaId, true)}>
                <span class="inline-block size-3 shrink-0 rounded-full" style:background={color(b.empresaColor)} aria-hidden="true"></span>
                <span class="min-w-0 flex-1">
                  <span class="block truncate font-medium">{b.origen} a {b.destino}</span>
                  <span class="block truncate text-xs text-tinta-2">{b.empresa}, bus {b.bus}, salió a las {horaDe(b.partida)}</span>
                </span>
                <span class="shrink-0 text-xs text-tinta-2 tabular-nums">{Math.round((estimadas.get(b.salidaId)?.progreso ?? 0) * 100)} %</span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
      {#if filtro.soloGps && simulados > 0 && visibles.length > 0}
        <p class="text-xs text-tinta-2 {lado}">{simulados === 1 ? 'Otro bus va' : `Otros ${simulados} van`} sin GPS. Apaga «Solo con GPS» para verlos con su posición simulada.</p>
      {:else if !filtro.soloGps}
        <p class="text-xs text-tinta-2 {lado}"><Icono nombre="info-outline" tam={14} class="mr-1 align-[-2px]" />Sin GPS, la posición es una simulación con la hora de salida, la distancia y una velocidad media. Se cambia por la del GPS cuando el bus la envía.</p>
      {/if}
    </aside>
  </div>
</div>
