/** Reglas puras de «Cobros por enlace» (ADR-077): etiquetas y la solicitud de un enlace nuevo. */
import { nitValido, normalizarNit } from '@/core/venta/nit'
import type { EstadoEnlace, EstadoIntento, SolicitudEnlace, UnidadVigencia } from './types'

type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast'

export const NOMBRE_CF = 'Consumidor final'

export const ESTADOS_ENLACE: Record<EstadoEnlace, { etiqueta: string; severidad: Severidad }> = {
  vigente: { etiqueta: 'Vigente', severidad: 'info' },
  pagado: { etiqueta: 'Pagado', severidad: 'success' },
  vencido: { etiqueta: 'Vencido', severidad: 'secondary' },
  anulado: { etiqueta: 'Anulado', severidad: 'secondary' },
}

export const ESTADOS_INTENTO: Record<EstadoIntento, string> = {
  autenticacion: 'En 3-D Secure',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  reembolsado: 'Cobrado de más: devuelto',
  reembolso_pendiente: 'Cobrado de más: devolver a mano',
}

/** Lo que se edita en la pantalla antes de generar el enlace. */
export interface FormularioEnlace {
  empresa: number | null
  cantidad: number | null
  unidad: UnidadVigencia
  facturar: boolean
  nit: string
  nombre: string
  correo: string
}

export function formularioInicial(empresa: number | null = null): FormularioEnlace {
  return { empresa, cantidad: 1, unidad: 'horas', facturar: false, nit: 'CF', nombre: NOMBRE_CF, correo: '' }
}

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Por qué todavía no se puede generar, o null. */
export function problemaDelFormulario(f: FormularioEnlace): string | null {
  if (f.empresa === null) return 'Elija la empresa que cobra.'
  if (f.cantidad === null || !Number.isInteger(f.cantidad) || f.cantidad < 1) return 'El margen es un número entero de 1 en adelante.'
  if (!f.facturar) return null
  const nit = normalizarNit(f.nit)
  if (!nitValido(nit)) return 'El NIT no es válido (dígito verificador). Si no tiene, use CF.'
  if (nit !== 'CF' && !f.nombre.trim()) return 'Indique el nombre del titular de la factura.'
  if (f.correo.trim() && !CORREO.test(f.correo.trim())) return 'El correo del titular no es válido.'
  return null
}

/** El cuerpo de `POST /pagos/enlaces`; sin «Crear factura», `factura: null`. */
export function solicitudEnlace(f: FormularioEnlace): SolicitudEnlace {
  const nit = normalizarNit(f.nit)
  return {
    empresa: f.empresa ?? 0,
    cantidad: f.cantidad ?? 0,
    unidad: f.unidad,
    factura: f.facturar
      ? { nit, nombre: f.nombre.trim() || (nit === 'CF' ? NOMBRE_CF : ''), correo: f.correo.trim() || null }
      : null,
  }
}
