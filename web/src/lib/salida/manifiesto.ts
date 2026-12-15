/** Los manifiestos de una salida en PDF: se abren en otra pestaña. */
import { textoDeError } from '#lib/api/http.ts'
import type { TipoManifiesto } from '#lib/dominio/salida/types.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { fetchManifiestoPdf } from './api.ts'

export const MANIFIESTOS: ReadonlyArray<{ tipo: TipoManifiesto; etiqueta: string; icono: string }> = [
  { tipo: 'interno', etiqueta: 'Manifiesto interno', icono: 'description-outline' },
  { tipo: 'piloto', etiqueta: 'Manifiesto del piloto', icono: 'sports-motorsports-outline' },
]

export async function abrirManifiesto(salidaId: number, tipo: TipoManifiesto): Promise<void> {
  // La pestaña se abre antes de esperar: después del await, el navegador la bloquearía.
  const pestana = window.open('', '_blank')
  try {
    const url = URL.createObjectURL(await fetchManifiestoPdf(salidaId, tipo))
    if (pestana) pestana.location.href = url
    else window.location.assign(url)
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    pestana?.close()
    avisos.error(textoDeError(e) || 'No se pudo generar el manifiesto.')
  }
}
