/** Descarga el PDF de un boleto como `boleto_{id}.pdf`. Avisa si no se pudo. */
import { textoDeError } from '#lib/api/http.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'
import { fetchBoletoPdf } from './api.ts'

export async function descargarBoletoPdf(id: number): Promise<boolean> {
  try {
    const url = URL.createObjectURL(await fetchBoletoPdf(id))
    const a = document.createElement('a')
    a.href = url
    a.download = `boleto_${id}.pdf`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return true
  } catch (e) {
    avisos.error(textoDeError(e) || 'No se pudo descargar el boleto.')
    return false
  }
}
