/**
 * Reglas puras del traslado de boletos (ADR-079) en la pantalla: dónde está
 * cada boleto, si cabe en un asiento, la propuesta por posición y lo que se
 * guarda. El backend vuelve a validar todo al guardar.
 *
 * Un asiento puede tener varios boletos con tramos que no se solapan (A→B y
 * B→C): lo que choca es el mismo asiento, en la misma salida, con tramos que
 * se solapan. El tramo de un boleto depende de la salida (su ruta puede ser
 * otra): sin tramo en la salida de un lado, el boleto no puede ir ahí.
 */
import { esAsiento } from '#lib/dominio/croquis/model.ts'
import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
import type {
  BoletoTraslado,
  Lado,
  MovimientoTraslado,
  PedidoTraslado,
  TramoTraslado,
  VistaTraslado,
} from './types.ts'

export const LADOS: readonly Lado[] = ['origen', 'destino']

export interface Lugar {
  lado: Lado
  asiento: number
}

/** Dónde está cada boleto ahora (por id). */
export type Plan = ReadonlyMap<number, Lugar>

export type Resultado = { ok: true; plan: Plan } | { ok: false; motivo: string }

const mismoLugar = (a: Lugar, b: Lugar) => a.lado === b.lado && a.asiento === b.asiento

/** Todos los boletos de los dos lados. */
export const boletos = (v: VistaTraslado): BoletoTraslado[] => [
  ...v.origen.boletos,
  ...v.destino.boletos,
]

/** Dónde estaba cada boleto al abrir la pantalla (en el cambio de bus, todos en el bus anterior). */
export function inicial(v: VistaTraslado): Plan {
  const plan = new Map<number, Lugar>()
  for (const lado of LADOS)
    for (const b of v[lado].boletos) plan.set(b.id, { lado, asiento: b.asiento })
  return plan
}

export const asientosDe = (v: VistaTraslado, lado: Lado): AsientoCroquis[] =>
  v[lado].croquis.filter(esAsiento)

export function asientoEn(v: VistaTraslado, lugar: Lugar): AsientoCroquis | undefined {
  return asientosDe(v, lugar.lado).find((a) => a.id === lugar.asiento)
}

export const tramoEn = (v: VistaTraslado, b: BoletoTraslado, lado: Lado): TramoTraslado | null =>
  b.tramos[String(v[lado].salidaId)] ?? null

const solapan = (a: TramoTraslado, b: TramoTraslado) => a[0] < b[1] && b[0] < a[1]

/** Los boletos que ocupan ese asiento, por número de parada en que suben. */
export function boletosEn(v: VistaTraslado, plan: Plan, lugar: Lugar): BoletoTraslado[] {
  return boletos(v)
    .filter((b) => {
      const l = plan.get(b.id)
      return !!l && mismoLugar(l, lugar)
    })
    .sort((a, b) => (tramoEn(v, a, lugar.lado)?.[0] ?? 0) - (tramoEn(v, b, lugar.lado)?.[0] ?? 0))
}

export const reservadoEn = (v: VistaTraslado, lugar: Lugar) =>
  v[lugar.lado].reservas.some((r) => r.asiento === lugar.asiento)

/** Por qué esos boletos no caben juntos en ese asiento (sin contar a los que se van de él), o null si caben. */
export function motivoNoCabe(
  v: VistaTraslado,
  plan: Plan,
  ids: readonly number[],
  lugar: Lugar,
  saliendo: readonly number[] = [],
): string | null {
  const asiento = asientoEn(v, lugar)
  if (!asiento) return 'Ese asiento no es del bus.'
  const fuera = new Set([...ids, ...saliendo])
  const ocupados: TramoTraslado[] = [
    ...boletosEn(v, plan, lugar)
      .filter((b) => !fuera.has(b.id))
      .map((b) => tramoEn(v, b, lugar.lado)!),
    ...v[lugar.lado].reservas
      .filter((r) => r.asiento === lugar.asiento)
      .map((r): TramoTraslado => [r.sube, r.baja]),
  ]
  const porId = new Map(boletos(v).map((b) => [b.id, b]))
  for (const id of ids) {
    const b = porId.get(id)!
    const tramo = tramoEn(v, b, lugar.lado)
    if (!tramo) return `El boleto ${b.id} (${b.trayecto}) no viaja en esa salida.`
    if (ocupados.some((o) => solapan(o, tramo)))
      return `El asiento ${asiento.numero} está ocupado en ese tramo.`
    ocupados.push(tramo)
  }
  return null
}

function con(plan: Plan, ids: readonly number[], lugar: Lugar): Map<number, Lugar> {
  const nuevo = new Map(plan)
  for (const id of ids) nuevo.set(id, { ...lugar })
  return nuevo
}

/** Pasa esos boletos a ese asiento si caben. */
export function mover(
  v: VistaTraslado,
  plan: Plan,
  ids: readonly number[],
  lugar: Lugar,
): Resultado {
  const motivo = motivoNoCabe(v, plan, ids, lugar)
  return motivo ? { ok: false, motivo } : { ok: true, plan: con(plan, ids, lugar) }
}

/**
 * Suelta los boletos de un asiento sobre otro: si caben, pasan; si no y el
 * otro está ocupado, intercambian lugar (así se resuelve un conflicto a mano).
 */
export function colocar(
  v: VistaTraslado,
  plan: Plan,
  ids: readonly number[],
  lugar: Lugar,
): Resultado {
  if (!ids.length) return { ok: false, motivo: 'No hay boletos que mover.' }
  const desde = plan.get(ids[0]!)!
  if (mismoLugar(desde, lugar)) return { ok: true, plan }
  const directo = mover(v, plan, ids, lugar)
  if (directo.ok) return directo
  const otros = boletosEn(v, plan, lugar).map((b) => b.id)
  if (!otros.length || reservadoEn(v, lugar)) return directo
  const motivo =
    motivoNoCabe(v, plan, ids, lugar, otros) ?? motivoNoCabe(v, plan, otros, desde, ids)
  if (motivo)
    return {
      ok: false,
      motivo: `No se pueden intercambiar: ${motivo.charAt(0).toLowerCase()}${motivo.slice(1)}`,
    }
  return { ok: true, plan: con(con(plan, ids, lugar), otros, desde) }
}

const distancia = (a: AsientoCroquis, b: AsientoCroquis) =>
  (a.fila - b.fila) ** 2 + (a.columna - b.columna) ** 2

/** Asientos del lado ordenados por cercanía a `ref`: misma planta, distancia, misma clase, número. */
function porCercania(asientos: readonly AsientoCroquis[], ref: AsientoCroquis): AsientoCroquis[] {
  const clave = (a: AsientoCroquis) => [
    a.planta === ref.planta ? 0 : 1,
    distancia(a, ref),
    a.clase === ref.clase ? 0 : 1,
    a.numero,
  ]
  return [...asientos].sort((a, b) => {
    const [x, y] = [clave(a), clave(b)]
    for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i]! - y[i]!
    return 0
  })
}

export interface Propuesta {
  plan: Plan
  movidos: number[]
  /** Los que no se pudieron pasar: su lugar del otro lado está ocupado o su ruta no pasa por ahí. */
  conflictos: number[]
}

/**
 * «Mover»: pasa al otro bus los boletos pedidos (sin pedir, todos los que
 * siguen en el de la izquierda) al asiento de la misma posición (planta,
 * fila, columna). Si en el otro bus no hay asiento en esa posición, al más
 * cercano libre. Si lo hay pero está ocupado: en el cambio de bus, al más
 * cercano libre (el bus nuevo está vacío; solo choca con los que ya se
 * pasaron); al pasar a otra salida, es un conflicto y el boleto no se mueve.
 */
export function porPosicion(v: VistaTraslado, plan: Plan, ids?: readonly number[]): Propuesta {
  const pedidos = new Set(ids ?? boletos(v).map((b) => b.id))
  const candidatos = boletos(v)
    .filter((b) => pedidos.has(b.id) && plan.get(b.id)?.lado === 'origen')
    .map((b) => ({ b, desde: asientoEn(v, plan.get(b.id)!)! }))
    .sort(
      (x, y) =>
        x.desde.numero - y.desde.numero ||
        (tramoEn(v, x.b, 'origen')?.[0] ?? 0) - (tramoEn(v, y.b, 'origen')?.[0] ?? 0),
    )
  const destino = asientosDe(v, 'destino')
  let actual: Plan = plan
  const movidos: number[] = []
  const conflictos: number[] = []
  for (const { b, desde } of candidatos) {
    const exacto = destino.find(
      (a) => a.planta === desde.planta && a.fila === desde.fila && a.columna === desde.columna,
    )
    const intentar = (a: AsientoCroquis) =>
      mover(v, actual, [b.id], { lado: 'destino', asiento: a.id! })
    let r: Resultado | null = exacto ? intentar(exacto) : null
    if (!r?.ok && (!exacto || v.modo === 'bus') && tramoEn(v, b, 'destino')) {
      for (const a of porCercania(destino, desde)) {
        const intento = intentar(a)
        if (intento.ok) {
          r = intento
          break
        }
      }
    }
    if (r?.ok) {
      actual = r.plan
      movidos.push(b.id)
    } else conflictos.push(b.id)
  }
  return { plan: actual, movidos, conflictos }
}

/** Boletos que no están donde empezaron. */
export function cambiados(v: VistaTraslado, plan: Plan): BoletoTraslado[] {
  const antes = inicial(v)
  return boletos(v).filter((b) => !mismoLugar(antes.get(b.id)!, plan.get(b.id)!))
}

/** Cambio de bus: los que siguen en el bus anterior (no se puede guardar así). */
export const pendientes = (v: VistaTraslado, plan: Plan): BoletoTraslado[] =>
  v.modo === 'bus' ? boletos(v).filter((b) => plan.get(b.id)?.lado === 'origen') : []

/** Pasar a una salida de otra empresa: las ventas que cambian de empresa se facturan de nuevo. */
export const entreEmpresas = (v: VistaTraslado): boolean =>
  v.modo === 'salida' && v.origen.empresa?.id !== v.destino.empresa?.id

/**
 * Entre empresas, ventas que quedarían con boletos en las dos salidas: su
 * factura es de una sola empresa, así que pasan enteras o no pasan.
 */
export function ventasPartidas(v: VistaTraslado, plan: Plan): number[] {
  if (!entreEmpresas(v)) return []
  const lados = new Map<number, Set<Lado>>()
  for (const b of boletos(v)) {
    const s = lados.get(b.venta) ?? new Set<Lado>()
    s.add(plan.get(b.id)!.lado)
    lados.set(b.venta, s)
  }
  return [...lados].filter(([, s]) => s.size > 1).map(([venta]) => venta)
}

/** Ventas que cambian de empresa (su factura se anula y se emite otra). */
export function ventasQueCambian(v: VistaTraslado, plan: Plan): number[] {
  if (!entreEmpresas(v)) return []
  const antes = inicial(v)
  return [
    ...new Set(
      boletos(v)
        .filter((b) => plan.get(b.id)!.lado !== antes.get(b.id)!.lado)
        .map((b) => b.venta),
    ),
  ]
}

/** Lo que se manda al guardar. En el cambio de bus van todos (todos cambian de asiento). */
export function pedido(v: VistaTraslado, plan: Plan): PedidoTraslado {
  const movimientos: MovimientoTraslado[] = cambiados(v, plan).map((b) => {
    const l = plan.get(b.id)!
    return { boleto: b.id, asiento: l.asiento, salida: v[l.lado].salidaId }
  })
  return v.modo === 'bus'
    ? { bus: v.destino.bus.id, movimientos }
    : { salida: v.destino.salidaId, movimientos }
}
