/** Los manifiestos de una salida en PDF: se abren en otra pestaña. */
import { abrirPdf } from '#lib/api/pdf.ts'
import type { TipoManifiesto } from '#lib/dominio/salida/types.ts'
import { fetchManifiestoPdf } from './api.ts'

export const MANIFIESTOS: ReadonlyArray<{ tipo: TipoManifiesto; etiqueta: string; icono: string }> = [
  { tipo: 'interno', etiqueta: 'Manifiesto interno', icono: 'description-outline' },
  { tipo: 'piloto', etiqueta: 'Manifiesto del piloto', icono: 'sports-motorsports-outline' },
]

export const abrirManifiesto = (salidaId: number, tipo: TipoManifiesto): Promise<void> => abrirPdf(fetchManifiestoPdf(salidaId, tipo), 'No se pudo generar el manifiesto.')
