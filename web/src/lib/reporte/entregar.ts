/** Entrega un reporte: el PDF se abre en otra pestaña; el Excel se descarga como `nombre.xlsx`. */
import { abrirPdf } from '#lib/api/pdf.ts'
import { textoDeError } from '#lib/api/http.ts'
import type { FormatoReporte } from '#lib/dominio/reporte/tipos.ts'
import { avisos } from '#lib/estado/avisos.svelte.ts'

const FALLA = 'No se pudo generar el reporte.'

export async function entregarReporte(archivo: () => Promise<Blob>, formato: FormatoReporte, nombre: string): Promise<void> {
  // La pestaña del PDF se abre dentro del clic; abrirPdf se encarga.
  if (formato === 'pdf') return abrirPdf(archivo(), FALLA)
  try {
    const url = URL.createObjectURL(await archivo())
    const a = document.createElement('a')
    a.href = url
    a.download = `${nombre}.${formato}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
    avisos.exito('Excel descargado.')
  } catch (e) {
    avisos.error(textoDeError(e) || FALLA)
  }
}
