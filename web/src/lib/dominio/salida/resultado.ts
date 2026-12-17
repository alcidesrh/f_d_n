/**
 * Mensajes del resultado de editar, anular o eliminar (con propagación):
 * qué se hizo y qué salidas quedaron sin tocar y por qué. Puro.
 */
import type { MotivoOmision, ResultadoOperacion } from './types.ts'

export type Operacion = 'editar' | 'anular' | 'eliminar'

const PARTICIPIO: Record<Operacion, [string, string]> = {
  editar: ['actualizada', 'actualizadas'],
  anular: ['anulada', 'anuladas'],
  eliminar: ['eliminada', 'eliminadas'],
}

export const MOTIVOS: Record<MotivoOmision, string> = {
  asientos: 'Tiene asientos vendidos o apartados: solo se le puede cambiar el bus (por uno con la misma distribución); para lo demás, reasigne o anule esos asientos en la venta.',
  otro_croquis: 'Tiene asientos vendidos o apartados y el bus nuevo tiene otra distribución: elija uno con la misma (los boletos pasan al mismo número) o reasígnelos en la venta.',
  conflicto: 'El bus está en otro viaje a esa hora.',
  historial: 'Tiene boletos en su historial: no se borra, anúlela.',
  estado: 'Está abordando, en ruta o finalizada: no se borra.',
  alcance: 'Es de una empresa en la que no puede eliminar salidas.',
}

/** Resumen de una línea para el toast. */
export function resumen(r: ResultadoOperacion, op: Operacion): { texto: string; severidad: 'success' | 'warning' | 'error' } {
  const n = r.aplicadas.length
  const omitidas = r.omitidas.length
  const [uno, varios] = PARTICIPIO[op]
  const hecho = n === 0 ? `Ninguna salida ${uno}` : n === 1 ? `1 salida ${uno}` : `${n} salidas ${varios}`
  if (!omitidas) return { texto: `${hecho}.`, severidad: 'success' }
  const texto = `${hecho}; ${omitidas === 1 ? '1 quedó' : `${omitidas} quedaron`} sin cambios.`
  return { texto, severidad: n === 0 ? 'error' : 'warning' }
}

/** Al eliminar, con asientos no hay alternativa de cambiar el bus: solo se avisa. */
const MOTIVOS_ELIMINAR: Partial<Record<MotivoOmision, string>> = {
  asientos: 'Tiene boletos vendidos o asientos apartados: no se eliminó. Reasígnelos o anúlelos en la venta, o anule la salida.',
}

/** Omitidas agrupadas por motivo, para listarlas al usuario. */
export function omitidasPorMotivo(r: ResultadoOperacion, op?: Operacion): Array<{ motivo: MotivoOmision; texto: string; salidas: ResultadoOperacion['omitidas'] }> {
  const grupos = new Map<MotivoOmision, ResultadoOperacion['omitidas']>()
  for (const o of r.omitidas) grupos.set(o.motivo, [...(grupos.get(o.motivo) ?? []), o])
  const textos = op === 'eliminar' ? { ...MOTIVOS, ...MOTIVOS_ELIMINAR } : MOTIVOS
  return [...grupos].map(([motivo, salidas]) => ({ motivo, texto: textos[motivo] ?? motivo, salidas }))
}
