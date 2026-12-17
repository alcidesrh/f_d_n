/** Un PDF protegido en otra pestaña: la pestaña se abre antes de esperar, porque después del await el navegador la bloquearía. */
import { textoDeError } from './http.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'

export async function abrirPdf(archivo: Promise<Blob>, siFalla: string): Promise<void> {
  const pestana = window.open('', '_blank')
  try {
    const url = URL.createObjectURL(await archivo)
    if (pestana) pestana.location.href = url
    else window.location.assign(url)
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (e) {
    pestana?.close()
    avisos.error(textoDeError(e) || siFalla)
  }
}
