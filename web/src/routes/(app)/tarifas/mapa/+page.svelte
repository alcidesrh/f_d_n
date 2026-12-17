<script lang="ts">
  /**
   * Tarifas sobre el mapa. Sin ruta: los enclaves activos con ubicación; un
   * clic elige el origen y otro el destino. Con una ruta: su trazo con las
   * paradas y, a medio camino de cada trayecto con tarifas, un número (el del
   * trayecto elegido sale aunque no tenga, para agregarle la primera). Clic en
   * el número: el diálogo con las tarifas editables. Modo «Por enclave»: clic
   * en un enclave pinta los enclaves con los que tiene tarifas, una línea a
   * cada uno y, sobre ella, el número de cada sentido; otro clic lo limpia.
   * Reglas en `#lib/dominio/tarifa`.
   */
  import { colorDeToken } from '#lib/ui/colores.ts'
  import type { Map as MapaLibre, Marker } from 'maplibre-gl'
  import { onMount, untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import type { Lugar } from '#lib/dominio/ruta/tipos.ts'
  import { fraccionesEnEnclave, otroExtremo, puntoMedio, tarifasDeEmpresas, trayectosConIndicador, type ParadaMapa, type RutaTarifasMapa } from '#lib/dominio/tarifa/mapa.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { alPulsar, asegurarCapas, BLANCO, encuadrar, Etiquetas, fijarDatos, globoAlPasar, GRIS_LUGAR } from '#lib/mapa/capas.ts'
  import { aLngLat, coleccion, linea, lineas, punto, type LatLng } from '#lib/mapa/geo.ts'
  import { maplibregl } from '#lib/mapa/maplibre.ts'
  import { montarMapa } from '#lib/mapa/mapa.ts'
  import { fetchOpcionesRutas } from '#lib/ruta/api.ts'
  import { fetchTarifasDeEnclave, fetchTarifasDeRuta, fetchTarifasDeTrayecto } from '#lib/tarifa/api.ts'
  import TrayectoDialogo from '#lib/tarifa/TrayectoDialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'

  let contenedor: HTMLElement
  let mapa = $state.raw<MapaLibre | null>(null)
  let etiquetas: Etiquetas | null = null
  let indicadores: Marker[] = []

  let lugares = $state<Lugar[]>([])
  let rutaValor = $state<string | null>(null)
  let origenId = $state<number | null>(null)
  let destinoId = $state<number | null>(null)
  let datos = $state.raw<RutaTarifasMapa | null>(null)
  let modoEnclave = $state(false)
  let enclaveId = $state<number | null>(null)
  let error = $state('')
  let mostrarNombres = $state(false)
  let maximizado = $state(false)
  /** Empresas desmarcadas en el diálogo (vacío = todas): cuentan también para los números del mapa. */
  let desmarcadas = $state<number[]>([])
  /** Id del trayecto cuyo diálogo está abierto. */
  let abierto = $state<number | null>(null)

  const idDe = (v: string | null) => (v === null || v === '' ? null : Number(v.split('/').pop()))
  const rutaId = $derived(idDe(rutaValor))
  const opcionesEnclave = $derived(lugares.filter((l) => l.activo).map((l) => ({ valor: String(l.id), etiqueta: l.nombre })))

  const color = (variable: `--${string}`, otro: string) => colorDeToken(variable, otro)
  const jade = () => color('--jade', 'oklch(0.498 0.097 168)')
  const ambar = () => color('--ambar', 'oklch(0.555 0.146 49)')

  /** Posición del enclave en la ruta cargada; -1 si no está. */
  const indiceParada = (id: number | null) => (id === null ? -1 : (datos?.ruta.paradas.findIndex((p) => p.enclaveId === id) ?? -1))

  /** Con una ruta y origen y destino elegidos, solo el trayecto entre ellos. */
  const trayectosVista = $derived.by(() => {
    const todos = datos?.trayectos ?? []
    if (rutaId === null || origenId === null || destinoId === null) return todos
    const desde = indiceParada(origenId)
    const hasta = indiceParada(destinoId)
    return todos.filter((t) => t.desde === desde && t.hasta === hasta)
  })

  /** Los trayectos con número, contando solo las tarifas de las empresas marcadas. */
  const trayectosIndicados = $derived.by(() => {
    const empresas = datos?.empresas ?? []
    const filtrados = trayectosVista.map((t) => ({ ...t, tarifas: tarifasDeEmpresas(t.tarifas, empresas, desmarcadas) }))
    return trayectosConIndicador(filtrados, origenId !== null && destinoId !== null)
  })

  /** Modo por enclave: los enclaves con los que el elegido tiene tarifas a la vista. */
  const enlazados = $derived.by(() => {
    const paradas = datos?.ruta.paradas ?? []
    return new Set(modoEnclave ? trayectosIndicados.map((t) => paradas[otroExtremo(t)]!.enclaveId) : [])
  })

  const trayectoAbierto = $derived(abierto === null ? null : (datos?.trayectos.find((t) => t.id === abierto) ?? null))
  const sinUbicar = $derived((datos?.ruta.paradas ?? []).filter((p) => p.activo && (p.latitud === null || p.longitud === null)).map((p) => p.nombre))

  const aviso = $derived.by(() => {
    if (modoEnclave) {
      if (enclaveId === null) return 'Toca un enclave para ver con cuáles tiene tarifas.'
      if (!datos) return ''
      const n = enlazados.size
      const nombre = datos.ruta.nombre
      return n === 0 ? `${nombre} no tiene tarifas con ningún enclave de las empresas marcadas.` : `${nombre} tiene tarifas con ${n} ${n === 1 ? 'enclave' : 'enclaves'}. Toca un número para verlas; otro toque en ${nombre} limpia el mapa.`
    }
    const ambos = origenId !== null && destinoId !== null
    if (ambos && origenId === destinoId) return 'El origen y el destino son el mismo enclave.'
    if (rutaId !== null) return ambos && datos && trayectosVista.length === 0 ? 'Esta ruta no tiene un trayecto de ese origen a ese destino (el origen va antes que el destino).' : ''
    if ((origenId === null) !== (destinoId === null)) return 'Elige también el otro extremo para ver el trayecto.'
    if (!ambos) return 'Elige una ruta, o toca dos enclaves en el mapa: el primero es el origen y el segundo el destino.'
    return ''
  })

  // Elegir -------------------------------------------------------------------
  function elegirRuta(v: string | null) {
    rutaValor = v
    if (v !== null) {
      origenId = null
      destinoId = null
    }
  }

  /** Clic en un enclave: el primero es el origen y el segundo el destino; clic en el origen lo quita. */
  function elegirEnclave(id: number) {
    if (modoEnclave) return void (enclaveId = enclaveId === id ? null : id)
    if (origenId === null) {
      origenId = id
      destinoId = null
    } else if (origenId === id) {
      origenId = destinoId
      destinoId = null
    } else destinoId = id
  }

  function cambiarModo(activo: boolean) {
    modoEnclave = activo
    rutaValor = null
    origenId = null
    destinoId = null
    enclaveId = null
    if (activo) mostrarNombres = true
  }

  function alternarMaximizado() {
    maximizado = !maximizado
    document.body.style.overflow = maximizado ? 'hidden' : ''
  }

  // Cargar -------------------------------------------------------------------
  const clave = $derived.by(() => {
    if (modoEnclave) return enclaveId === null ? 'enclaves' : `enclave:${enclaveId}`
    if (rutaId !== null) return `ruta:${rutaId}`
    if (origenId !== null && destinoId !== null && origenId !== destinoId) return `trayecto:${origenId}-${destinoId}`
    return 'enclaves'
  })

  const pedir = (c: string) => {
    const [tipo, resto] = c.split(':') as [string, string]
    if (tipo === 'enclave') return fetchTarifasDeEnclave(Number(resto))
    if (tipo === 'ruta') return fetchTarifasDeRuta(Number(resto))
    const [o, d] = resto.split('-')
    return fetchTarifasDeTrayecto(Number(o), Number(d))
  }
  const mensaje = (e: unknown) => (e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver las tarifas.' : textoDeError(e))

  let carga = 0
  $effect(() => {
    const c = clave
    untrack(() => void cargar(c))
  })

  async function cargar(c: string) {
    const mia = ++carga
    error = ''
    datos = null
    abierto = null
    if (c === 'enclaves') return
    try {
      const r = await pedir(c)
      if (mia !== carga) return
      datos = r
      enfocar()
    } catch (e) {
      if (mia === carga) error = mensaje(e)
    }
  }

  /** Tras crear, cambiar o borrar una tarifa: lee de nuevo sin vaciar el mapa (el diálogo sigue abierto). */
  async function recargar() {
    if (clave === 'enclaves') return
    const mia = ++carga
    try {
      const r = await pedir(clave)
      if (mia === carga) datos = r
    } catch (e) {
      if (mia === carga) error = mensaje(e)
    }
  }

  // Dibujar ------------------------------------------------------------------
  const ubicado = <T extends { latitud: number | null; longitud: number | null }>(x: T): boolean => x.latitud !== null && x.longitud !== null
  const enMapa = <T extends { latitud: number | null; longitud: number | null; activo: boolean }>(x: T[]) => x.filter((l) => l.activo && ubicado(l))
  const en = (x: { latitud: number | null; longitud: number | null }): LatLng => [x.latitud!, x.longitud!]
  const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

  function prepararCapas(m: MapaLibre) {
    for (const id of ['tarifas-lugares', 'tarifas-linea', 'tarifas-tramo', 'tarifas-paradas']) fijarDatos(m, id, coleccion([]))
    asegurarCapas(m, [
      {
        id: 'tarifas-lugares',
        type: 'circle',
        source: 'tarifas-lugares',
        paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, 4, 16, 15], 'circle-color': ['get', 'relleno'], 'circle-stroke-color': GRIS_LUGAR, 'circle-stroke-width': 2 },
      },
      { id: 'tarifas-linea', type: 'line', source: 'tarifas-linea', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.85 } },
      { id: 'tarifas-tramo', type: 'line', source: 'tarifas-tramo', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 6, 'line-opacity': 0.95 } },
      {
        id: 'tarifas-paradas',
        type: 'circle',
        source: 'tarifas-paradas',
        paint: {
          'circle-radius': ['interpolate', ['linear'], ['zoom'], 5, ['case', ['get', 'punta'], 6, 4], 16, ['case', ['get', 'punta'], 17, 15]],
          'circle-color': ['get', 'relleno'],
          'circle-stroke-color': ['get', 'color'],
          'circle-stroke-width': 2,
        },
      },
    ])
  }

  function dibujar(m: MapaLibre) {
    const verde = jade()
    const origen = ambar()
    const conRuta = rutaId !== null
    const elegido = modoEnclave ? enclaveId : origenId

    // Los enclaves: sin ruta, todos los activos con ubicación.
    const ubicados = conRuta ? [] : enMapa(lugares)
    const relleno = (id: number) => (id === elegido ? origen : enlazados.has(id) ? verde : BLANCO)
    fijarDatos(m, 'tarifas-lugares', coleccion(ubicados.map((l) => punto(en(l), { id: l.id, nombre: l.nombre, relleno: relleno(l.id) }))))

    const paradas = datos?.ruta.paradas ?? []
    if (modoEnclave) {
      // Una línea del elegido a cada enclave con el que tiene tarifas.
      const desde = paradas[0]
      const otros = desde && ubicado(desde) ? paradas.slice(1).filter((p) => ubicado(p) && enlazados.has(p.enclaveId)) : []
      fijarDatos(m, 'tarifas-linea', lineas(otros.map((p) => linea([en(desde!), en(p)], { color: verde }))))
      fijarDatos(m, 'tarifas-tramo', coleccion([]))
      fijarDatos(m, 'tarifas-paradas', coleccion([]))
    } else {
      const conUbicacion = paradas.filter(ubicado)
      fijarDatos(m, 'tarifas-linea', lineas([linea(conUbicacion.map(en), { color: verde })]))
      const io = indiceParada(origenId)
      const id = indiceParada(destinoId)
      const tramo = conRuta && io !== -1 && id !== -1 && io < id ? paradas.slice(io, id + 1).filter(ubicado).map(en) : []
      fijarDatos(m, 'tarifas-tramo', lineas([linea(tramo, { color: origen })]))
      fijarDatos(
        m,
        'tarifas-paradas',
        coleccion(
          conUbicacion.flatMap((p, i) => {
            if (!p.activo) return []
            const punta = i === 0 || i === conUbicacion.length - 1
            return [punto(en(p), { enclaveId: p.enclaveId, nombre: p.nombre, color: verde, punta, relleno: p.enclaveId === origenId ? origen : punta ? verde : BLANCO })]
          }),
        ),
      )
    }

    // Los nombres.
    if (etiquetas) {
      const conNombre = (idL: number) => (modoEnclave && enclaveId !== null ? idL === enclaveId || enlazados.has(idL) : mostrarNombres)
      if (!conRuta) etiquetas.fijar(enMapa(lugares).filter((l) => conNombre(l.id)).map((l) => ({ clave: `l${l.id}`, en: en(l), texto: l.nombre })))
      else if (mostrarNombres) etiquetas.fijar(enMapa(paradas).map((p) => ({ clave: `p${p.enclaveId}`, en: en(p), texto: p.nombre })))
      else etiquetas.limpiar()
    }

    dibujarNumeros(m, paradas)
  }

  /** El punto a `f` del camino del enclave elegido (`paradas[0]`) a la parada `i`. */
  function enElEnlace(paradas: ParadaMapa[], i: number, f: number): LatLng | null {
    const a = paradas[0]
    const b = paradas[i]
    if (!a || !b || !ubicado(a) || !ubicado(b)) return null
    return [a.latitud! + (b.latitud! - a.latitud!) * f, a.longitud! + (b.longitud! - a.longitud!) * f]
  }

  /** Un número por trayecto con tarifas (o el elegido), a medio camino de su tramo. */
  function dibujarNumeros(m: MapaLibre, paradas: ParadaMapa[]) {
    for (const i of indicadores) i.remove()
    indicadores = []
    if (!datos) return
    const fracciones = modoEnclave ? fraccionesEnEnclave(trayectosIndicados) : null
    for (const t of trayectosIndicados) {
      const donde = fracciones ? enElEnlace(paradas, otroExtremo(t), fracciones.get(t.id)!) : puntoMedio(paradas, t.desde, t.hasta)
      if (!donde) continue
      const n = t.tarifas.length
      const texto = `${t.origen} → ${t.destino}: ${n === 0 ? 'sin tarifas' : `${n} ${n === 1 ? 'tarifa' : 'tarifas'}`}`
      const boton = document.createElement('button')
      boton.type = 'button'
      boton.className = 'mapa-boton tarifa-numero'
      boton.textContent = String(n)
      boton.title = texto
      boton.setAttribute('aria-label', texto)
      // El ratón no le da el foco: el navegador desplazaría la página y el clic se perdería.
      boton.addEventListener('mousedown', (e) => e.preventDefault())
      boton.addEventListener('click', (e) => {
        e.stopPropagation()
        abierto = t.id
      })
      indicadores.push(new maplibregl.Marker({ element: boton }).setLngLat(aLngLat(donde)).addTo(m))
    }
  }

  function enfocar(animar = true) {
    const m = mapa
    if (!m) return
    const puntos = datos ? datos.ruta.paradas.filter(ubicado).map(en) : enMapa(lugares).map(en)
    encuadrar(m, puntos, { margen: 48, maxZoom: 10, animar })
  }

  $effect(() => {
    // Todo lo que cambia el dibujo.
    void [datos, lugares, rutaId, origenId, destinoId, modoEnclave, enclaveId, enlazados, mostrarNombres, trayectosIndicados]
    if (mapa) dibujar(mapa)
  })

  const alTeclear = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && maximizado && abierto === null) alternarMaximizado()
  }

  onMount(() => {
    window.addEventListener('keydown', alTeclear)
    fetchOpcionesRutas()
      .then((o) => {
        lugares = o.lugares
        enfocar(false)
      })
      .catch((e) => (error = mensaje(e)))
    const desmontar = montarMapa(contenedor, (m) => {
      etiquetas = new Etiquetas(m)
      prepararCapas(m)
      alPulsar(m, 'tarifas-lugares', (p) => elegirEnclave(Number(p.id)))
      alPulsar(m, 'tarifas-paradas', (p) => elegirEnclave(Number(p.enclaveId)))
      globoAlPasar(m, 'tarifas-lugares', (p) => (mostrarNombres ? null : escapar(String(p.nombre ?? ''))))
      mapa = m
      enfocar(false)
    })
    return () => {
      window.removeEventListener('keydown', alTeclear)
      document.body.style.overflow = ''
      for (const i of indicadores) i.remove()
      desmontar()
    }
  })
</script>

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-4 px-4 pt-5 pb-6 lg:px-8 {maximizado ? 'fixed inset-0 z-30 max-w-none overflow-auto bg-anden pt-3' : ''}">
  <div class="grid grid-cols-1 gap-3 @3xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)_auto] @3xl:items-end">
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">Ruta</span>
      <SelectorRelacion destino="Ruta" valor={rutaValor} onelegir={(v) => elegirRuta(typeof v === 'string' ? v : null)} placeholder="Todos los enclaves" deshabilitado={modoEnclave} />
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">Origen</span>
      <SelectorRelacion opciones={opcionesEnclave} valor={origenId === null ? null : String(origenId)} onelegir={(v) => (origenId = idDe(typeof v === 'string' ? v : null))} placeholder="Cualquiera" deshabilitado={modoEnclave} />
    </div>
    <div class="flex flex-col gap-1">
      <span class="text-sm font-medium">Destino</span>
      <SelectorRelacion opciones={opcionesEnclave} valor={destinoId === null ? null : String(destinoId)} onelegir={(v) => (destinoId = idDe(typeof v === 'string' ? v : null))} placeholder="Cualquiera" deshabilitado={modoEnclave} />
    </div>
    <button type="button" class="grid size-10 place-items-center justify-self-end rounded-md text-tinta-2 hover:bg-realce" aria-pressed={maximizado}
      aria-label={maximizado ? 'Salir de pantalla completa' : 'Ver el mapa en pantalla completa'} title={maximizado ? 'Salir de pantalla completa (Esc)' : 'Pantalla completa'} onclick={alternarMaximizado}>
      <Icono nombre={maximizado ? 'fullscreen-exit' : 'fullscreen'} />
    </button>
  </div>

  <div class="flex flex-wrap items-center gap-x-6 gap-y-2">
    <Interruptor activo={mostrarNombres} oncambio={(v) => (mostrarNombres = v)}>Nombres de los enclaves</Interruptor>
    <Interruptor activo={modoEnclave} oncambio={cambiarModo}>Por enclave</Interruptor>
    <!-- El aviso ocupa siempre su línea: el mapa no salta al elegir. -->
    <p class="min-h-[1lh] min-w-0 flex-1 truncate text-sm text-tinta-2" title={aviso} aria-live="polite">{aviso}</p>
  </div>

  <div bind:this={contenedor} class="overflow-hidden rounded-lg border border-linea {maximizado ? 'min-h-[24rem] flex-1' : 'h-[clamp(24rem,66dvh,46rem)]'}" role="application" aria-label="Mapa de tarifas"></div>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if sinUbicar.length}
    <p class="text-sm text-tinta-3">Sin ubicación en el mapa: {sinUbicar.join(', ')}.</p>
  {/if}
</div>

{#if trayectoAbierto && datos}
  <TrayectoDialogo trayecto={trayectoAbierto} empresas={datos.empresas} bind:desmarcadas oncerrar={() => (abierto = null)} oncambio={recargar} />
{/if}
