/**
 * Transporte de la venta de asientos (`/api/venta/*`, `/api/agencias/*`).
 * Los errores de negocio llegan como `HttpError` con `body: ErrorVenta`.
 */
import { HttpError, blob, http } from '#lib/api/http.ts'
import type {
  AsientoOcupado,
  BoletoOperable,
  Cliente,
  ClienteDatos,
  ClienteParecido,
  Comprobante,
  ContextoVenta,
  Cotizacion,
  DetalleAsiento,
  ErrorVenta,
  EstadoAgencia,
  PedidoReasignacion,
  PedidoVenta,
  PermisosBoleto,
  ResultadoAnulacion,
  SalidaDetalle,
  SalidaResumen,
} from '#lib/dominio/venta/types.ts'

export const fetchContexto = () => http.get<ContextoVenta>('/venta/contexto')

/** Salidas de un día, o de un rango con hora (`desde`–`hasta`, "AAAA-MM-DDTHH:MM"), por origen y destino. */
export function fetchSalidas(cuando: { fecha: string } | { desde: string; hasta: string }, estacion: number | null, destino: number | null = null) {
  const q = new URLSearchParams('fecha' in cuando ? { fecha: cuando.fecha } : { desde: cuando.desde, hasta: cuando.hasta })
  if (estacion) q.set('estacion', String(estacion))
  if (destino) q.set('destino', String(destino))
  return http.get<SalidaResumen[]>(`/venta/salidas?${q}`)
}

export const fetchSalida = (id: number) => http.get<SalidaDetalle>(`/venta/salidas/${id}`)

/** Ocupados para el tramo y los libres que conviene vender (`recomendados`, ADR-030). */
export const fetchOcupacion = (salida: number, trayecto: number | null, silent = false) =>
  http.get<{ asientos: AsientoOcupado[]; recomendados: AsientoOcupado[] }>(`/venta/salidas/${salida}/ocupacion${trayecto ? `?trayecto=${trayecto}` : ''}`, { silent })

export const fetchDetalleAsiento = (salida: number, asiento: number) => http.get<DetalleAsiento>(`/venta/salidas/${salida}/asientos/${asiento}`, { silent: true })

export const cotizar = (body: { salida: number; trayecto: number | null; asientos: number[]; cobrarTrayectoCompleto?: boolean; cortesia?: boolean; venta?: number }) =>
  http.post<Cotizacion>('/venta/cotizacion', body, { silent: true })

export const vender = (pedido: PedidoVenta) => http.post<Comprobante>('/venta/ventas', pedido)

/** Comprobante de una venta; con `boletos`, solo esos (de un mismo viaje). */
export const fetchComprobante = (id: number, boletos?: number[]) => http.get<Comprobante>(`/venta/ventas/${id}${boletos?.length ? `?boletos=${boletos.join(',')}` : ''}`)

export const fetchPermisosBoleto = () => http.get<PermisosBoleto>('/venta/boletos/permisos', { silent: true })

export const fetchBoletos = (ids: number[]) => http.get<BoletoOperable[]>(`/venta/boletos?ids=${ids.join(',')}`)

export const anularBoletos = (boletos: number[], motivo: string) => http.post<ResultadoAnulacion>('/venta/boletos/anular', { boletos, motivo })

/** Devuelve el comprobante de los boletos nuevos (para imprimir el ticket). */
export const reasignarBoletos = (pedido: PedidoReasignacion) => http.post<Comprobante>('/venta/boletos/reasignar', pedido)

export const buscarClientes = (q: string) => http.get<Cliente[]>(`/venta/clientes?q=${encodeURIComponent(q)}`, { silent: true })

/** Razón social de un NIT según la SAT (404 si no existe). */
export const consultarNit = (nit: string) => http.get<{ nit: string; nombre: string }>(`/venta/nit?nit=${encodeURIComponent(nit)}`, { silent: true })

export const crearCliente = (datos: ClienteDatos) => http.post<Cliente>('/venta/clientes', datos)

/** Clientes ya registrados que se parecen a los datos del formulario (ADR-068). */
export const clientesParecidos = (datos: Partial<ClienteDatos>, excepto?: number) =>
  http.post<ClienteParecido[]>('/venta/clientes/parecidos', { ...datos, excepto }, { silent: true })

export const clienteComodin = () => http.post<Cliente>('/venta/clientes/comodin')

export const editarCliente = (id: number, datos: ClienteDatos) => http.put<Cliente>(`/venta/clientes/${id}`, datos)

export interface CatalogosCliente {
  tiposDocumento: Array<{ id: number; nombre: string; sigla: string | null }>
  naciones: Array<{ id: number; nombre: string }>
}
export const fetchCatalogosCliente = () => http.get<CatalogosCliente>('/venta/clientes/catalogos', { silent: true })

export const fetchSaldoAgencia = (id: number) => http.get<EstadoAgencia>(`/agencias/${id}/saldo`)

export const depositarAgencia = (id: number, body: { importe: number; referencia?: string; observacion?: string; bonificacion?: boolean }) =>
  http.post<EstadoAgencia>(`/agencias/${id}/depositos`, body)

export const ajustarAgencia = (id: number, body: { importe: number; observacion: string }) => http.post<EstadoAgencia>(`/agencias/${id}/ajustes`, body)

/** PDF del comprobante (lleva el Bearer, por eso no es un enlace). */
export const fetchComprobantePdf = (id: number) => blob(`/venta/ventas/${id}/pdf`)

/** Cuerpo de negocio de un error de la API de venta, si lo es. */
export function errorVenta(error: unknown): ErrorVenta | null {
  if (!(error instanceof HttpError)) return null
  const body = error.body as Partial<ErrorVenta> | null
  return body && typeof body === 'object' && typeof body.error === 'string' ? ({ codigo: 'error', ...body } as ErrorVenta) : null
}
