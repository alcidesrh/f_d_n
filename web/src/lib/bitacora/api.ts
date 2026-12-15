/** Bitácora de un registro: quién hizo qué y cuándo (`GET /api/bitacora/{tipo}/{id}`). */
import { http } from '#lib/api/http.ts'
import type { Bitacora, TipoBitacora } from '#lib/dominio/bitacora/types.ts'

export const fetchBitacora = (tipo: TipoBitacora, id: number) => http.get<Bitacora>(`/bitacora/${tipo}/${id}`)
