/** Mi cuenta: datos, foto, contraseña y reportes de quien tiene sesión (`MiCuentaController`, `MisReportesController`). */
import { http, subir } from '#lib/api/http.ts'

export interface Cuenta {
  id: number
  username: string
  nombre: string
  apellido: string | null
  email: string | null
  telefono: string | null
  nit: string | null
  direccion: string | null
  /** Ruta firmada de la API, estable mientras no cambie la foto. */
  foto: string | null
  empresa: string | null
  estacion: string | null
  agencia: string | null
  roles: string[]
  /** La apariencia guardada en la cuenta, tal como se guardó (`null` si nunca). */
  apariencia: Record<string, unknown> | null
}

export type DatosCuenta = Pick<Cuenta, 'nombre' | 'apellido' | 'email' | 'telefono' | 'nit' | 'direccion'>

export interface ReporteSuscribible {
  codigo: string
  nombre: string
  descripcion: string
  /** Sale cada mañana con lo del día anterior; si no, al ocurrir. */
  diario: boolean
  /** Su alcance le permite recibirlo. */
  puede: boolean
  /** Por qué no puede, si no puede. */
  motivo: string | null
  suscrito: boolean
  porChat: boolean
  porCorreo: boolean
}

export interface MisReportes {
  reportes: ReporteSuscribible[]
  /** El correo de la cuenta: sin él no hay envío por correo. */
  correo: string | null
}

export const fetchCuenta = () => http.get<Cuenta>('/me/cuenta')
export const guardarCuenta = (datos: DatosCuenta) => http.put<Cuenta>('/me/cuenta', datos)
export const cambiarPassword = (actual: string, password: string) => http.post<{ ok: true }>('/me/password', { actual, password })
export const subirFoto = (imagen: Blob) => subir<Cuenta>('/me/foto', imagen, 'foto.jpg', undefined, 'foto')
export const quitarFoto = () => http.delete<Cuenta>('/me/foto')
export const fetchMisReportes = () => http.get<MisReportes>('/me/reportes')
/** Los dos en false: deja de recibirlo. */
export const cambiarReporte = (codigo: string, porChat: boolean, porCorreo: boolean) => http.put<MisReportes>(`/me/reportes/${codigo}`, { porChat, porCorreo })
