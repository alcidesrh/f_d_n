/** Venta en línea: compras de la página, su configuración y los mensajes de contacto (`/api/pagina/*`, `pagina.administrar`). */
import { http } from '#lib/api/http.ts'
import type { AccionCompra, ConfiguracionPagina, DatosComprador, FacturaReemitida, MensajeContacto, Opcion, PaginaCompras } from '#lib/dominio/pagina-web/tipos.ts'

export const fetchCompras = (query: string) => http.get<PaginaCompras>(`/pagina/compras?${query}`)

// Anular y reasignar van por la venta de boletos.
export const editarComprador = (id: number, datos: DatosComprador) => http.put<AccionCompra>(`/pagina/compras/${id}/comprador`, datos)
export const posponerCompra = (id: number, motivo: string) => http.post<AccionCompra<number[]>>(`/pagina/compras/${id}/posponer`, { motivo })
export const reemitirFactura = (id: number) => http.post<AccionCompra<FacturaReemitida>>(`/pagina/compras/${id}/factura`, {})
export const reenviarBoleto = (id: number, correo: string) => http.post<AccionCompra<string>>(`/pagina/compras/${id}/correo`, { correo })

export type OpcionesPagina = { empresas: Opcion[]; estaciones: Array<Opcion & { departamento: string | null }>; departamento: string | null }
export const fetchOpcionesPagina = () => http.get<OpcionesPagina>('/pagina/opciones')

export const fetchConfiguracion = () => http.get<ConfiguracionPagina>('/pagina/configuracion')
export const guardarConfiguracion = (datos: Pick<ConfiguracionPagina, 'recargoPorciento' | 'ventaEnLinea' | 'cierreMinutos' | 'tasaDolar' | 'mantenimiento' | 'modificaciones'>) =>
  http.put<ConfiguracionPagina>('/pagina/configuracion', datos)

export const fetchMensajes = () => http.get<{ items: MensajeContacto[]; sinLeer: number }>('/pagina/mensajes')
export const marcarMensaje = (id: number, leido: boolean) => http.patch<{ id: number; leido: boolean }>(`/pagina/mensajes/${id}`, { leido }, { headers: { 'Content-Type': 'application/json' } })

/** El PDF que se le envía al cliente (todos los viajes, con los datos de la factura). */
export const boletoPdf = (token: string) => `/api/publico/compras/${token}/boleto.pdf?ver=1`
