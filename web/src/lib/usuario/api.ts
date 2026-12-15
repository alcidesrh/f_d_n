/** Acciones propias de los usuarios: contraseña, suplantación y borrado con sus dependencias. */
import { http } from '#lib/api/http.ts'
import type { CambiosSuplantacion, ConfiguracionSuplantacion } from '#lib/dominio/suplantacion/tipos.ts'

/** Qué hacer con los registros de una tabla que apuntan al usuario. */
export type AccionDependencia = 'desvincular' | 'eliminar'

/** Una tabla con registros que dependen de los usuarios elegidos. */
export interface GrupoDependencia {
  tabla: string
  columna: string
  /** Nombre corto de la entidad (si la tabla es una entidad). */
  entidad: string | null
  anulable: boolean
  total: number
  acciones: AccionDependencia[]
  /** Muestra de hasta 50 registros. */
  registros: { id: number; etiqueta: string }[]
}

export interface ResultadoEliminacion {
  usuarios: number
  tablas: Record<string, { accion: AccionDependencia; filas: number }>
}

export const cambiarClave = (id: number | string, password: string) => http.post<{ sesionesCerradas: number }>(`/usuarios/${id}/password`, { password })

export const analizarEliminacion = (ids: number[]) => http.post<{ grupos: GrupoDependencia[] }>('/usuarios/eliminacion/analizar', { ids })
export const eliminarUsuarios = (ids: number[], decisiones: Record<string, AccionDependencia>) => http.post<ResultadoEliminacion>('/usuarios/eliminacion', { ids, decisiones })

export const fetchConfigSuplantacion = () => http.get<ConfiguracionSuplantacion>('/suplantacion/configuracion')
export const guardarConfigSuplantacion = (cambios: CambiosSuplantacion) => http.put<ConfiguracionSuplantacion>('/suplantacion/configuracion', cambios)

/** Una fila del listado de usuarios, con lo que estas acciones muestran. */
export interface UsuarioFila {
  id?: unknown
  username?: unknown
  nombre?: unknown
  apellido?: unknown
}

export const numeroDeUsuario = (u: UsuarioFila) => String(u.id ?? '').split('/').pop() ?? ''
export const nombreDeUsuario = (u: UsuarioFila) => [u.nombre, u.apellido].filter((v) => typeof v === 'string' && v).join(' ')
