/** Mantenimiento de flota (`/api/mantenimiento/*`, permiso `orden_mantenimiento.ver`). */
import { http } from '#lib/api/http.ts'
import type { RespuestaMantenimiento } from '#lib/dominio/mantenimiento/estado.ts'

/** En qué va cada bus con cada plan activo. */
export const fetchMantenimiento = () => http.get<RespuestaMantenimiento>('/mantenimiento/estado')
