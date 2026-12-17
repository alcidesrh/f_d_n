<script lang="ts">
  /**
   * El mapa de MapLibre del inicio (chunk aparte con MapLibre, su worker y el
   * mapa base). Dibuja la `vista`: la red de fondo, el trayecto con borde
   * blanco, los puntos y las etiquetas que no se pisan. Sin destino, las rutas
   * del ciclo se dibujan una por una (`CicloRutas`). Zoom acotado al país, sin
   * rotar y con gestos cooperativos: la rueda y un dedo siguen moviendo la página.
   */
  import type { AddLayerObject, Map as MapaLibre, MapMouseEvent } from 'maplibre-gl'
  import { onMount } from 'svelte'
  import { CicloRutas } from '#lib/dominio/cicloRutas.ts'
  import { EtiquetasMapa } from '#lib/dominio/etiquetasMapa.ts'
  import type { Vista } from '#lib/dominio/mapaRutas.ts'
  import { nombreCorto } from '#lib/dominio/recorrido.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { plegarAtribucion } from '#lib/mapa/atribucion.ts'
  import { asegurarCapas, encuadrar, fijarDatos } from '#lib/mapa/capas.ts'
  import { estiloBase } from '#lib/mapa/estilo.ts'
  import { coleccion, linea, lineas, punto, type LatLng } from '#lib/mapa/geo.ts'
  import { cargarManifiesto } from '#lib/mapa/manifiesto.ts'
  import { maplibregl } from '#lib/mapa/maplibre.ts'
  import 'maplibre-gl/dist/maplibre-gl.css'

  let { vista }: { vista: Vista } = $props()
  const lengua = usarIdioma()
  let contenedor = $state<HTMLElement | null>(null)
  let mapa: MapaLibre | null = null
  let etiquetas: EtiquetasMapa | null = null
  let ciclo: CicloRutas | null = null
  let listo = false

  const FLOTA = '#1b3f7a'
  const ORIGEN = '#0f2d57'
  const CAPAS: AddLayerObject[] = [
    {
      id: 'red',
      type: 'line',
      source: 'red',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': FLOTA, 'line-width': 1.5, 'line-dasharray': [2, 2], 'line-opacity': ['case', ['boolean', ['get', 'fondo'], false], 0.22, 0.6] },
    },
    { id: 'caminos-borde', type: 'line', source: 'caminos', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 7, 'line-opacity': 0.9 } },
    { id: 'caminos', type: 'line', source: 'caminos', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 4 } },
    {
      id: 'puntos',
      type: 'circle',
      source: 'puntos',
      paint: {
        'circle-radius': ['case', ['boolean', ['get', 'extremo'], false], 6, 3.5],
        'circle-color': '#ffffff',
        'circle-stroke-width': ['case', ['boolean', ['get', 'extremo'], false], 3, 2],
        'circle-stroke-color': ['get', 'color'],
      },
    },
  ]

  const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

  function dibujar(v: Vista, animar: boolean) {
    const m = mapa
    if (!m || !listo) return
    const enCiclo = v.ciclo.length > 0
    fijarDatos(m, 'red', lineas(v.red.map((l) => linea(l, { fondo: v.extremos.length > 0 }))))
    fijarDatos(m, 'caminos', lineas(v.caminos.flatMap((c) => c.lineas.map((l) => linea(l, { color: c.color })))))
    const enCamino = new Map<number, string>()
    for (const c of v.caminos) for (const id of c.enclaves) enCamino.set(id, c.color)
    const extremos = new Set(v.extremos.map((e) => e.id))
    const origen = v.extremos[0]?.id
    const color = (id: number) => (id === origen && enCamino.has(id) ? ORIGEN : (enCamino.get(id) ?? FLOTA))
    fijarDatos(m, 'puntos', coleccion(v.puntos.map((e) => punto([e.lat, e.lng], { id: String(e.id), nombre: e.nombre, extremo: extremos.has(e.id), color: color(e.id) }))))
    asegurarCapas(m, CAPAS)
    m.setPaintProperty('caminos', 'line-dasharray', [2, 1.5])
    etiquetas?.fijar([
      ...v.extremos.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: nombreCorto(e.nombre) })),
      ...v.intermedios.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: nombreCorto(e.nombre), parada: true })),
    ])
    const encuadre: LatLng[] = enCiclo
      ? v.ciclo.flatMap((r) => r.paradas.map((e) => [e.lat, e.lng] as LatLng))
      : v.caminos.length
        ? v.caminos.flatMap((c) => c.lineas.flat())
        : v.extremos.length
          ? v.extremos.map((e) => [e.lat, e.lng] as LatLng)
          : v.red.flat()
    encuadrar(m, encuadre, { margen: 40, maxZoom: 10, animar })
    if (enCiclo) ciclo?.iniciar(v.ciclo)
    else ciclo?.detener()
  }

  function globoAlPasar(m: MapaLibre) {
    const globo = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: 'mapa-globo', offset: 10, maxWidth: '18rem' })
    const mostrar = (e: MapMouseEvent) => {
      const { x, y } = e.point
      const f = m
        .queryRenderedFeatures(
          [
            [x - 5, y - 5],
            [x + 5, y + 5],
          ],
          { layers: ['puntos'] },
        )
        .find((f) => f.properties?.nombre)
      m.getCanvas().style.cursor = f ? 'pointer' : ''
      if (!f) return void globo.remove()
      globo
        .setLngLat(f.geometry.type === 'Point' ? (f.geometry.coordinates as [number, number]) : e.lngLat)
        .setHTML(escapar(String(f.properties.nombre)))
        .addTo(m)
    }
    m.on('mousemove', mostrar)
    m.on('click', mostrar)
    m.on('mouseout', () => globo.remove())
  }

  onMount(() => {
    let observador: ResizeObserver | undefined
    let vivo = true
    void cargarManifiesto().then((manifiesto) => {
      const el = contenedor
      if (!el || !vivo) return
      try {
        mapa = new maplibregl.Map({
          container: el,
          style: estiloBase(manifiesto, 'light', location.origin),
          center: [-90.25, 15.45],
          zoom: 6,
          minZoom: 4,
          maxZoom: 13,
          maxBounds: [
            [-100, 9],
            [-80, 23],
          ],
          cooperativeGestures: true,
          dragRotate: false,
          pitchWithRotate: false,
          touchPitch: false,
          maxPitch: 0,
          renderWorldCopies: false,
          fadeDuration: 0,
          pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
          attributionControl: { compact: true },
          locale: {
            'NavigationControl.ZoomIn': lengua.t('mapa.acercar'),
            'NavigationControl.ZoomOut': lengua.t('mapa.alejar'),
            'CooperativeGesturesHandler.MobileHelpText': lengua.t('mapa.gestosMovil'),
            'CooperativeGesturesHandler.WindowsHelpText': lengua.t('mapa.gestosWindows'),
            'CooperativeGesturesHandler.MacHelpText': lengua.t('mapa.gestosMac'),
          },
        })
      } catch {
        const aviso = document.createElement('p')
        aviso.className = 'grid h-full place-items-center p-4 text-center text-sm text-grava'
        aviso.textContent = lengua.t('mapa.sinWebgl')
        el.append(aviso)
        return
      }
      const m = mapa
      m.touchZoomRotate.disableRotation()
      m.keyboard.disableRotation()
      m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-left')
      etiquetas = new EtiquetasMapa(m)
      ciclo = new CicloRutas(m)
      m.once('load', () => {
        plegarAtribucion(m)
        listo = true
        dibujar(vista, false)
        globoAlPasar(m)
      })
      observador = new ResizeObserver(() => {
        m.resize()
        dibujar(vista, false)
      })
      observador.observe(el)
    })
    return () => {
      vivo = false
      observador?.disconnect()
      ciclo?.destruir()
      ciclo = null
      mapa?.remove()
      mapa = null
    }
  })

  $effect(() => {
    dibujar(vista, true)
  })
</script>

<div bind:this={contenedor} class="h-full w-full"></div>

<style>
  :global(.mapa-ciclo) {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    overflow: visible;
    pointer-events: none;
  }
  :global(.mapa-ciclo__borde),
  :global(.mapa-ciclo__linea) {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  :global(.mapa-ciclo__borde) {
    stroke: #ffffff;
    stroke-opacity: 0.9;
    stroke-width: 6.5;
  }
  :global(.mapa-ciclo__linea) {
    stroke: var(--color-naranja);
    stroke-width: 4;
  }
  :global(.mapa-ciclo__punta),
  :global(.mapa-ciclo__parada) {
    fill: #ffffff;
    stroke: var(--color-flota);
    stroke-width: 2;
  }
  :global(.mapa-ciclo__punta) {
    stroke-width: 3;
  }
  :global(.mapa-etiqueta) {
    width: 0;
    height: 0;
  }
  :global(.mapa-chip) {
    position: absolute;
    top: 0;
    left: 9px;
    transform: translateY(-50%);
    padding: 1px 7px;
    font-size: 0.75rem;
    line-height: 1.45;
    font-weight: 650;
    color: var(--color-papel);
    background: var(--color-flota);
    border-radius: 999px;
    white-space: nowrap;
    pointer-events: none;
  }
  :global(.mapa-chip--izquierda) {
    left: auto;
    right: 9px;
  }
  :global(.mapa-chip--arriba),
  :global(.mapa-chip--abajo) {
    left: 0;
    top: -8px;
    transform: translate(-50%, -100%);
  }
  :global(.mapa-chip--abajo) {
    top: 8px;
    transform: translate(-50%, 0);
  }
  :global(.mapa-chip--parada) {
    color: var(--color-flota);
    background: var(--color-papel);
    box-shadow: 0 0 0 1px var(--color-linea-2);
  }
  :global(.mapa-globo .maplibregl-popup-content) {
    padding: 6px 10px;
    border-radius: 8px;
    font: inherit;
    font-size: 0.8125rem;
    color: var(--color-tinta);
  }
</style>
