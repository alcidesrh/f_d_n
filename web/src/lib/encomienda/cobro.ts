/** Lo que se ofrece primero al cobrar una encomienda: efectivo y quetzales, si existen. */
import type { ContextoEncomienda } from '#lib/dominio/encomienda/types.ts'

export const tipoPagoInicial = (c: ContextoEncomienda | null) => c?.tiposPago.find((t) => /efectivo/i.test(t.nombre))?.id ?? c?.tiposPago[0]?.id ?? null
export const monedaInicial = (c: ContextoEncomienda | null) => c?.monedas.find((m) => m.sigla === 'GTQ')?.id ?? c?.monedas[0]?.id ?? null
