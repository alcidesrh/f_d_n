<script lang="ts">
  /**
   * La ruta en el mapa: las paradas con coordenadas unidas en orden, el origen
   * y el destino más marcados, y con su nombre los lugares activos que quedan
   * sobre el trayecto. Las paradas sin ubicación se nombran debajo.
   */
  import { colorDeToken } from '#lib/ui/colores.ts'
  import type { Map as MapaLibre } from 'maplibre-gl'
  import { onMount } from 'svelte'
  import { sobreElTrayecto, type PuntoGeo } from '#lib/dominio/ruta/trayecto.ts'
  import { asegurarCapas, BLANCO, encuadrar, Etiquetas, fijarDatos, GRIS_LUGAR } from '#lib/mapa/capas.ts'
  import { coleccion, linea, lineas, punto, type LatLng } from '#lib/mapa/geo.ts'
  import { montarMapa } from '#lib/mapa/mapa.ts'

  type Punto = { nombre: string; latitud: number | null; longitud: number | null; activo: boolean }
  let { paradas, lugares = [] }: { paradas: Punto[]; lugares?: Punto[] } = $props()

  let contenedor: HTMLElement
  let mapa = $state.raw<MapaLibre | null>(null)
  let etiquetas: Etiquetas | null = null

  const ubicadas = $derived(paradas.filter((p) => p.latitud !== null && p.longitud !== null))
  const sinUbicar = $derived(paradas.filter((p) => p.activo && (p.latitud === null || p.longitud === null)).map((p) => p.nombre))

  const jade = () => colorDeToken('--jade', 'oklch(0.511 0.086 186.4)')

  function dibujar(m: MapaLibre) {
    const color = jade()
    const puntos = ubicadas.map((p) => [p.latitud!, p.longitud!] as LatLng)
    const cerca = sobreElTrayecto(lugares.filter((l) => l.activo), puntos as PuntoGeo[])
    fijarDatos(m, 'ruta-lugares', coleccion(cerca.map((l) => punto([l.latitud!, l.longitud!]))))
    etiquetas?.fijar(cerca.map((l, i) => ({ clave: `${i}|${l.nombre}`, en: [l.latitud!, l.longitud!], texto: l.nombre })))
    fijarDatos(m, 'ruta-linea', lineas([linea(puntos, { color })]))
    fijarDatos(m, 'ruta-paradas', coleccion(puntos.flatMap((p, i) => (ubicadas[i]!.activo ? [punto(p, { color, punta: i === 0 || i === puntos.length - 1 })] : []))))
    asegurarCapas(m, [
      { id: 'ruta-lugares', type: 'circle', source: 'ruta-lugares', paint: { 'circle-radius': 3, 'circle-color': BLANCO, 'circle-stroke-color': GRIS_LUGAR, 'circle-stroke-width': 2 } },
      { id: 'ruta-linea', type: 'line', source: 'ruta-linea', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': 0.85 } },
      {
        id: 'ruta-paradas',
        type: 'circle',
        source: 'ruta-paradas',
        paint: { 'circle-radius': ['case', ['get', 'punta'], 6, 4], 'circle-color': ['case', ['get', 'punta'], ['get', 'color'], BLANCO], 'circle-stroke-color': ['get', 'color'], 'circle-stroke-width': 2 },
      },
    ])
    encuadrar(m, puntos, { margen: 24, maxZoom: 10, animar: false })
  }

  onMount(() =>
    montarMapa(contenedor, (m) => {
      etiquetas = new Etiquetas(m)
      mapa = m
    }),
  )

  $effect(() => {
    void ubicadas
    void lugares
    if (mapa) dibujar(mapa)
  })
</script>

<div class="flex flex-col gap-2">
  <div bind:this={contenedor} class="h-[clamp(16rem,45vh,32rem)] overflow-hidden rounded-lg border border-linea" role="img" aria-label="Mapa de la ruta con {ubicadas.length} paradas ubicadas"></div>
  {#if sinUbicar.length}<p class="text-xs text-tinta-3">Sin ubicación en el mapa: {sinUbicar.join(', ')}.</p>{/if}
</div>
