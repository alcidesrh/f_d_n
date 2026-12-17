/**
 * Crear, cambiar y borrar tarifas desde el mapa (`/tarifas/mapa`). Puro: lo
 * que se manda a la API por cada cambio en línea y por el alta, y la
 * validación del alta. Va por REST (`/api/boleto_tarifas`): el `Date` de
 * GraphQL solo acepta `AAAA-MM-DD` y las horas no pasarían. El usuario lo
 * pone el backend con la sesión (`AsignarUsuarioTarifa`).
 */
import type { TarifaMapa } from './mapa.ts'

/** Lo que se edita en línea en cada fila. */
export type CampoTarifa = 'clase' | 'busClaseId' | 'busId' | 'horaDesde' | 'horaHasta' | 'precio'

export type ClaseAsiento = TarifaMapa['clase']

export const CLASES_ASIENTO: Array<{ value: ClaseAsiento; label: string }> = [
  { value: 'A', label: 'A' },
  { value: 'B', label: 'B' },
]

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/

const iri = (recurso: string, id: number | null) => (id === null ? null : `/api/${recurso}/${id}`)

/** `HH:mm` (de un `<input type="time">`, que puede traer segundos) o `null` si está vacía o no es una hora. */
export function horaDe(valor: unknown): string | null {
  if (typeof valor !== 'string') return null
  const hhmm = valor.trim().slice(0, 5)
  return HORA.test(hhmm) ? hhmm : null
}

/** Cuerpo del PATCH de un campo; `null` si el valor no sirve (una clase vacía, un precio negativo). */
export function cambioDeTarifa(campo: CampoTarifa, valor: unknown): Record<string, unknown> | null {
  switch (campo) {
    case 'clase':
      return valor === 'A' || valor === 'B' ? { clase: valor } : null
    case 'busClaseId':
      return { busClase: iri('bus_clases', typeof valor === 'number' ? valor : null) }
    case 'busId':
      return { bus: iri('buses', typeof valor === 'number' ? valor : null) }
    case 'horaDesde':
    case 'horaHasta':
      // Vacía = sin ese extremo; algo que no es una hora no se guarda.
      if (valor === null || valor === '') return { [campo]: null }
      return horaDe(valor) === null ? null : { [campo]: horaDe(valor) }
    case 'precio':
      return typeof valor === 'number' && Number.isFinite(valor) && valor >= 0 ? { precioMonto: valor } : null
  }
}

// ---- Alta -------------------------------------------------------------------

export interface NuevaTarifa {
  nombre: string
  empresaId: number | null
  clase: ClaseAsiento | null
  busClaseId: number | null
  busId: number | null
  horaDesde: string | null
  horaHasta: string | null
  precio: number | null
  vigenteDesde: Date | null
}

/** El formulario recién abierto: nombre del trayecto, clase A, rige desde ahora y, si hay una sola empresa posible, esa. */
export function nuevaTarifa(trayecto: { origen: string; destino: string }, ahora: Date, empresaUnica: number | null = null): NuevaTarifa {
  return {
    nombre: `${trayecto.origen} → ${trayecto.destino}`,
    empresaId: empresaUnica,
    clase: 'A',
    busClaseId: null,
    busId: null,
    horaDesde: null,
    horaHasta: null,
    precio: null,
    vigenteDesde: ahora,
  }
}

export type ErroresTarifa = Partial<Record<keyof NuevaTarifa, string>>

/**
 * Lo que falta o no sirve. `sinEmpresa`: puede crear tarifas para todas las
 * empresas (alcance sobre todas); si no, la empresa es obligatoria.
 */
export function erroresNuevaTarifa(f: NuevaTarifa, sinEmpresa: boolean): ErroresTarifa {
  const errores: ErroresTarifa = {}
  if (!f.nombre.trim()) errores.nombre = 'Escriba un nombre.'
  if (f.empresaId === null && !sinEmpresa) errores.empresaId = 'Elija la empresa.'
  if (f.clase === null) errores.clase = 'Elija la clase de asiento.'
  if (f.precio === null || !Number.isFinite(f.precio)) errores.precio = 'Escriba el precio.'
  else if (f.precio < 0) errores.precio = 'El precio no puede ser negativo.'
  if (f.horaDesde && !horaDe(f.horaDesde)) errores.horaDesde = 'Hora no válida.'
  if (f.horaHasta && !horaDe(f.horaHasta)) errores.horaHasta = 'Hora no válida.'
  if (!f.vigenteDesde || Number.isNaN(f.vigenteDesde.getTime())) errores.vigenteDesde = 'Elija desde cuándo rige.'
  return errores
}

const dos = (n: number) => String(n).padStart(2, '0')

/** `AAAA-MM-DDTHH:mm` en la hora local (la del navegador, la misma de la estación). */
export function fechaHoraLocal(d: Date): string {
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}T${dos(d.getHours())}:${dos(d.getMinutes())}`
}

/** Cuerpo del POST del alta, con el trayecto fijo. Antes, `erroresNuevaTarifa` sin errores. */
export function altaDeTarifa(f: NuevaTarifa, trayectoId: number): Record<string, unknown> {
  return {
    nombre: f.nombre.trim(),
    trayecto: iri('trayectos', trayectoId),
    empresa: iri('empresas', f.empresaId),
    clase: f.clase,
    busClase: iri('bus_clases', f.busClaseId),
    bus: iri('buses', f.busId),
    horaDesde: horaDe(f.horaDesde),
    horaHasta: horaDe(f.horaHasta),
    precioMonto: f.precio,
    vigenteDesde: f.vigenteDesde ? fechaHoraLocal(f.vigenteDesde) : null,
  }
}
