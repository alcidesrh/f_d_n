import type { Map as MapLibre } from 'maplibre-gl'

/**
 * Pliega la atribución (Protomaps y OpenStreetMap) desde que carga el mapa: MapLibre
 * la abre cuando llegan las fuentes y solo la pliega al arrastrar el mapa. El crédito
 * no se quita (la licencia de OpenStreetMap lo exige): queda en el botón «i» y se abre
 * al pulsarlo. Se llama en el `load` del mapa, no al crearlo.
 */
export function plegarAtribucion(mapa: MapLibre): void {
  mapa.getContainer().querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show')
}
