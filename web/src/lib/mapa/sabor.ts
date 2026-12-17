/**
 * Apariencia del mapa base (ADR-055): la del mapa estándar de OpenStreetMap que
 * se usaba con Leaflet, sobre las teselas vectoriales de Protomaps.
 *
 * - `SABOR_OSM`: los colores de OpenStreetMap Carto (tierra crema, agua celeste,
 *   bosques y parques verdes, límites morados) en lugar del gris de Protomaps.
 * - `colorearVias`: las carreteras por categoría, como en Carto (autopista rosa,
 *   troncal salmón, primaria naranja, secundaria amarilla, el resto blancas con
 *   borde gris). Protomaps las agrupa (`highway`, `major_road`); la categoría de
 *   OpenStreetMap llega en `kind_detail`.
 * - `oscurecer`: el tema oscuro es el mismo de antes, el claro pasado por el filtro
 *   que Leaflet aplicaba a sus mosaicos, `invert(1) hue-rotate(180deg)
 *   brightness(0.95) contrast(0.9)`, calculado sobre cada color del estilo.
 */
import { LIGHT, type Flavor } from '@protomaps/basemaps'
import type { LayerSpecification } from 'maplibre-gl'
import { enOklch, leerColor, rgbaEnOklch } from '#lib/ui/oklch.ts'

export { leerColor }

const TIERRA = 'oklch(0.953 0.009 84.6)'
const AGUA = 'oklch(0.841 0.046 217.5)'
const ETIQUETA_AGUA = 'oklch(0.586 0.096 249.8)'
const BOSQUE = 'oklch(0.821 0.08 136.6)'
const PARQUE = 'oklch(0.938 0.08 147)'
const GRIS_BORDE = 'oklch(0.792 0 0)'

export const SABOR_OSM: Flavor = {
  ...LIGHT,
  background: TIERRA,
  earth: TIERRA,
  park_a: PARQUE,
  park_b: PARQUE,
  hospital: 'oklch(0.993 0.034 107)',
  industrial: 'oklch(0.908 0.025 331.9)',
  school: 'oklch(0.993 0.034 107)',
  wood_a: BOSQUE,
  wood_b: BOSQUE,
  pedestrian: 'oklch(0.901 0.015 286.1)',
  scrub_a: 'oklch(0.856 0.061 123)',
  scrub_b: 'oklch(0.856 0.061 123)',
  glacier: 'oklch(0.932 0.016 196.9)',
  sand: 'oklch(0.935 0.048 91.3)',
  beach: 'oklch(0.956 0.072 95.5)',
  aerodrome: 'oklch(0.928 0.007 88.6)',
  runway: 'oklch(0.797 0.024 285.8)',
  water: AGUA,
  zoo: 'oklch(0.938 0.08 147)',
  military: 'oklch(0.927 0.019 41.8)',
  tunnel_other_casing: GRIS_BORDE,
  tunnel_minor_casing: GRIS_BORDE,
  tunnel_link_casing: GRIS_BORDE,
  tunnel_major_casing: GRIS_BORDE,
  tunnel_highway_casing: GRIS_BORDE,
  tunnel_other: 'oklch(0.97 0 0)',
  tunnel_minor: 'oklch(0.97 0 0)',
  tunnel_link: 'oklch(0.97 0 0)',
  tunnel_major: 'oklch(0.97 0 0)',
  tunnel_highway: 'oklch(0.97 0 0)',
  pier: 'oklch(0.953 0.009 84.6)',
  buildings: 'oklch(0.863 0.014 60.5)',
  minor_service_casing: GRIS_BORDE,
  minor_casing: GRIS_BORDE,
  link_casing: GRIS_BORDE,
  major_casing_late: 'oklch(0.65 0 0)',
  highway_casing_late: 'oklch(0.591 0.213 7.2)',
  other: 'oklch(0.735 0.152 28.1)',
  minor_service: 'oklch(1 0 0)',
  minor_a: 'oklch(1 0 0)',
  minor_b: 'oklch(1 0 0)',
  link: 'oklch(1 0 0)',
  major_casing_early: 'oklch(0.65 0 0)',
  major: 'oklch(1 0 0)',
  highway_casing_early: 'oklch(0.591 0.213 7.2)',
  highway: 'oklch(0.752 0.105 7.8)',
  railway: 'oklch(0.545 0 0)',
  boundaries: 'oklch(0.554 0.082 328.2)',
  bridges_other_casing: GRIS_BORDE,
  bridges_minor_casing: GRIS_BORDE,
  bridges_link_casing: GRIS_BORDE,
  bridges_major_casing: 'oklch(0.65 0 0)',
  bridges_highway_casing: 'oklch(0.591 0.213 7.2)',
  bridges_other: 'oklch(0.735 0.152 28.1)',
  bridges_minor: 'oklch(1 0 0)',
  bridges_link: 'oklch(1 0 0)',
  bridges_major: 'oklch(1 0 0)',
  bridges_highway: 'oklch(0.752 0.105 7.8)',
  roads_label_minor: 'oklch(0.321 0 0)',
  roads_label_minor_halo: 'oklch(1 0 0)',
  roads_label_major: 'oklch(0.321 0 0)',
  roads_label_major_halo: 'oklch(1 0 0)',
  ocean_label: ETIQUETA_AGUA,
  subplace_label: 'oklch(0.45 0 0)',
  subplace_label_halo: 'oklch(1 0 0)',
  city_label: 'oklch(0.252 0 0)',
  city_label_halo: 'oklch(1 0 0)',
  state_label: 'oklch(0.554 0.082 328.2)',
  state_label_halo: 'oklch(1 0 0)',
  country_label: 'oklch(0.554 0.082 328.2)',
  address_label: 'oklch(0.51 0 0)',
  address_label_halo: 'oklch(1 0 0)',
  landcover: {
    // A poca escala (zoom < 7), suave como en Carto: ahí casi todo es tierra.
    barren: 'oklch(0.927 0.016 67.6)',
    farmland: 'oklch(0.947 0.036 110.5)',
    forest: 'oklch(0.906 0.043 129)',
    glacier: 'oklch(0.932 0.016 196.9)',
    grassland: 'oklch(0.934 0.035 126.5)',
    scrub: 'oklch(0.923 0.031 118.9)',
    urban_area: 'oklch(0.904 0.001 17.2)',
  },
}

/** Relleno y borde de cada categoría de carretera de OpenStreetMap (`kind_detail`), los de Carto. */
const VIAS: Record<string, [relleno: string, borde: string]> = {
  motorway: ['oklch(0.752 0.105 7.8)', 'oklch(0.591 0.213 7.2)'],
  trunk: ['oklch(0.825 0.089 37.9)', 'oklch(0.582 0.162 35.3)'],
  primary: ['oklch(0.897 0.077 74.2)', 'oklch(0.57 0.12 74.9)'],
  secondary: ['oklch(0.969 0.076 110.1)', 'oklch(0.56 0.127 116.8)'],
  tertiary: ['oklch(1 0 0)', 'oklch(0.65 0 0)'],
}

/** Capas de autopistas y vías principales (normales, puentes y túneles; relleno o borde). */
const CAPA_VIA = /^roads_(?:bridges_|tunnels_)?(highway|major)(_casing(?:_early|_late)?)?$/

function porCategoria(parte: 0 | 1, otro: string): unknown {
  return ['match', ['get', 'kind_detail'], ...Object.entries(VIAS).flatMap(([via, colores]) => [via, colores[parte]]), otro]
}

/**
 * Ancho de las vías principales, el de Carto: se ven desde la vista de todo el país
 * (Protomaps las deja de un píxel hasta el zoom 12). El borde va por fuera
 * (`line-gap-width`), así que relleno y borde comparten la medida.
 */
const ANCHO_VIA = ['interpolate', ['exponential', 1.6], ['zoom'], 5, 0.6, 8, 1.6, 10, 3, 12, 5, 15, 9, 18, 18]

/** Pinta las carreteras principales por categoría y con el ancho de Carto (las capas son las de `layers()` de Protomaps, sin prefijo). */
export function colorearVias(capas: LayerSpecification[], sabor: Flavor = SABOR_OSM): LayerSpecification[] {
  return capas.map((capa) => {
    const m = CAPA_VIA.exec(capa.id)
    if (!m || capa.type !== 'line') return capa
    const borde = m[2] !== undefined
    const otro = m[1] === 'highway' ? (borde ? sabor.highway_casing_early : sabor.highway) : borde ? sabor.major_casing_early : sabor.major
    const ancho = borde ? { 'line-gap-width': ANCHO_VIA } : { 'line-width': ANCHO_VIA }
    return { ...capa, paint: { ...capa.paint, ...ancho, 'line-color': porCategoria(borde ? 1 : 0, otro) } } as LayerSpecification
  })
}

const limitar = (x: number) => Math.min(1, Math.max(0, x))

/**
 * El filtro de los mosaicos oscuros de Leaflet sobre un color, paso a paso como lo
 * aplica el navegador: invertir, girar el tono 180° (matriz de la especificación
 * de Filter Effects), 95 % de brillo y 90 % de contraste. Lo que no es un color,
 * igual.
 */
export function filtroOscuro(color: string): string {
  const c = leerColor(color)
  if (!c) return color
  const [r, g, b] = c.slice(0, 3).map((x) => 1 - x / 255) as [number, number, number]
  const girado = [
    -0.574 * r + 1.43 * g + 0.144 * b,
    0.426 * r + 0.43 * g + 0.144 * b,
    0.426 * r + 1.43 * g - 0.856 * b,
  ].map(limitar)
  const final = girado.map((x) => Math.round(limitar((limitar(x * 0.95) - 0.5) * 0.9 + 0.5) * 255))
  return rgbaEnOklch([final[0]!, final[1]!, final[2]!, c[3]])
}

/** Cada color del `paint` de las capas (también dentro de expresiones) pasado por `f`. */
function pintar(capas: LayerSpecification[], f: (color: string) => string): LayerSpecification[] {
  const valor = (v: unknown): unknown => (typeof v === 'string' ? f(v) : Array.isArray(v) ? v.map(valor) : v)
  return capas.map((capa) => {
    if (!capa.paint) return capa
    const paint = Object.fromEntries(Object.entries(capa.paint).map(([clave, v]) => [clave, clave.endsWith('-color') ? valor(v) : v]))
    return { ...capa, paint } as LayerSpecification
  })
}

/** Las capas en el tema oscuro: cada color de su `paint` pasado por `filtroOscuro`. */
export const oscurecer = (capas: LayerSpecification[]): LayerSpecification[] => pintar(capas, filtroOscuro)

/** Los colores que traen las capas de Protomaps (hex) pasados a oklch, como el resto. */
export const enOklchCapas = (capas: LayerSpecification[]): LayerSpecification[] => pintar(capas, enOklch)
