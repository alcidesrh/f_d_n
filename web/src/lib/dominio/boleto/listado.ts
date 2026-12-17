/**
 * Listado de boletos (espejo de `App\Venta\Boleto\Listado\FiltroBoletos`):
 * filtros del formulario → query string, etiquetas de estado y documento, y
 * qué acciones del panel admite el boleto elegido. Funciones puras.
 */
import { normalizar, palabras } from '#lib/dominio/texto.ts'
import type { BoletoFila, CanalVenta, EstadoBoleto, OrdenBoletos, PuedeBoleto, TipoDocumento } from '#lib/dominio/boleto/types.ts'

type Severidad = 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast'

export const ESTADOS: Array<{ valor: EstadoBoleto; etiqueta: string; severidad: Severidad }> = [
  { valor: 'emitido', etiqueta: 'Emitido', severidad: 'info' },
  { valor: 'chequeado', etiqueta: 'Chequeado', severidad: 'success' },
  { valor: 'transito', etiqueta: 'En tránsito', severidad: 'warn' },
  { valor: 'finalizado', etiqueta: 'Finalizado', severidad: 'secondary' },
  { valor: 'cancelado', etiqueta: 'Cancelado', severidad: 'warn' },
  { valor: 'anulado', etiqueta: 'Anulado', severidad: 'danger' },
  { valor: 'reasignado', etiqueta: 'Reasignado', severidad: 'contrast' },
  { valor: 'pospuesto', etiqueta: 'Pospuesto', severidad: 'warn' },
]

export const etiquetaEstado = (e: string) => ESTADOS.find((x) => x.valor === e) ?? { valor: e, etiqueta: e, severidad: 'secondary' as const }

export const DOCUMENTOS: Array<{ valor: TipoDocumento; etiqueta: string }> = [
  { valor: 'factura', etiqueta: 'Factura' },
  { valor: 'pendiente', etiqueta: 'Factura pendiente' },
  { valor: 'sin_factura', etiqueta: 'Sin factura' },
  { valor: 'agencia', etiqueta: 'Agencia' },
  { valor: 'cortesia', etiqueta: 'Cortesía' },
  { valor: 'voucher', etiqueta: 'Voucher' },
]

/** Canales de venta del filtro; «Página» es la página web. */
export const CANALES: Array<{ valor: CanalVenta; etiqueta: string }> = [
  { valor: 'estacion', etiqueta: 'Estación' },
  { valor: 'agencia', etiqueta: 'Agencia' },
  { valor: 'web', etiqueta: 'Página' },
]

/** "Factura - SERIE 123", "Voucher", … (la columna "Documento" del legado). */
export function documentoTexto(d: BoletoFila['documento']): string {
  const etiqueta = DOCUMENTOS.find((x) => x.valor === d.tipo)?.etiqueta ?? d.tipo
  return d.tipo === 'factura' && d.numero !== null ? `${etiqueta} - ${[d.serie, d.numero].filter(Boolean).join(' ')}` : etiqueta
}

export interface FiltroBoletos {
  /** `AAAA-MM-DD`, ambos incluidos; entra el boleto cuya salida y cuya venta caen en el rango. */
  desde: string | null
  hasta: string | null
  /** `AAAA-MM-DD`: el día de la salida, en cualquier fecha de venta; con él no aplica el rango. */
  fecha: string | null
  /** `HH:MM`, con `fecha`: solo las salidas a esa hora exacta. */
  hora: string | null
  id: number | null
  salida: number | null
  /** Vacío = todos. */
  estados: EstadoBoleto[]
  asiento: number | null
  clase: 'A' | 'B' | null
  serie: string
  factura: number | null
  /** Id de la estación donde sube. */
  origen: number | null
  /** Id de la estación donde baja. */
  destino: number | null
  /** Ids de las empresas de la salida; vacío = todas. */
  empresas: number[]
  /** Id de la ruta de la salida (la fijada en la leyenda del calendario). */
  ruta: number | null
  /** Canales de la venta; vacío = todos. */
  canales: CanalVenta[]
  /** Solo las ventas creadas por el usuario de la sesión. */
  mios: boolean
}

export interface Pagina {
  pagina: number
  porPagina: number
  orden: OrdenBoletos
  dir: 'asc' | 'desc'
}

/** Sin fechas el backend usa 30 días antes y después de hoy (como el legado). */
export function filtroInicial(desde: string | null = null, hasta: string | null = null): FiltroBoletos {
  return {
    desde,
    hasta,
    fecha: null,
    hora: null,
    id: null,
    salida: null,
    estados: [],
    asiento: null,
    clase: null,
    serie: '',
    factura: null,
    origen: null,
    destino: null,
    empresas: [],
    ruta: null,
    canales: [],
    mios: false,
  }
}

export const paginaInicial = (): Pagina => ({ pagina: 1, porPagina: 15, orden: 'creada', dir: 'desc' })

/** Query string para `GET /api/boletos`; sin los valores vacíos. */
export function aQuery(f: FiltroBoletos, p: Pagina): string {
  const q = new URLSearchParams()
  const poner = (clave: string, v: string | number | null | undefined) => {
    const t = v === null || v === undefined ? '' : String(v).trim()
    if (t !== '') q.set(clave, t)
  }
  poner('desde', f.desde)
  poner('hasta', f.hasta)
  poner('fecha', f.fecha)
  poner('hora', f.hora)
  poner('id', f.id)
  poner('salida', f.salida)
  poner('estado', f.estados.join(','))
  poner('asiento', f.asiento)
  poner('clase', f.clase)
  poner('serie', f.serie)
  poner('factura', f.factura)
  poner('origen', f.origen)
  poner('destino', f.destino)
  poner('empresa', f.empresas.join(','))
  poner('ruta', f.ruta)
  poner('canal', f.canales.join(','))
  poner('mios', f.mios ? 1 : null)
  q.set('pagina', String(p.pagina))
  q.set('porPagina', String(p.porPagina))
  q.set('orden', p.orden)
  q.set('dir', p.dir)
  return q.toString()
}

/** Cuántos filtros (además del rango de fechas) hay aplicados. */
export function filtrosActivos(f: FiltroBoletos): number {
  const { desde: _d, hasta: _h, fecha: _f, estados, canales, empresas, mios, ...resto } = f
  return Object.values(resto).filter((v) => v !== null && v !== '').length + (estados.length ? 1 : 0) + (canales.length ? 1 : 0) + (empresas.length ? 1 : 0) + (mios ? 1 : 0)
}

/** Clic en una columna ordenable: la misma alterna la dirección; otra empieza descendente. */
export function alternarOrden(p: Pagina, orden: OrdenBoletos): Pagina {
  return { ...p, pagina: 1, orden, dir: p.orden === orden && p.dir === 'desc' ? 'asc' : 'desc' }
}

export type AccionBoleto = 'consultar' | 'bitacora' | 'cancelar' | 'revertir' | 'anular' | 'chequear' | 'reasignar' | 'correo' | 'factura' | 'pdf' | 'chat'

export interface EstadoAccion {
  /** Se muestra (las que exigen un permiso que no tiene, no). */
  visible: boolean
  habilitada: boolean
  /** Por qué no se puede, para el tooltip. */
  motivo: string | null
  /** Se puede solo con una autorización (ADR-040): se intenta y el backend la usa o dice qué pedir. */
  conAutorizacion?: boolean
}

/**
 * Qué acciones del panel admite el boleto elegido. Las que cambian su
 * estado las decide el backend (`b.acciones`, el workflow del boleto,
 * ADR-037); aquí solo se suman el permiso de quien mira y las que no son
 * transiciones (correo, factura). Al operar, el backend vuelve a validar
 * lo que depende de quién y de la base (estación, asiento libre, venta
 * completa). Anular y reasignar sin el permiso, con la salida ya pasada de
 * hora (ADR-040) o con el boleto o su salida en un estado que ya no lo
 * permite (ADR-058) se ofrecen con autorización.
 */
export function disponibilidad(b: BoletoFila | null, puede: PuedeBoleto): Record<AccionBoleto, EstadoAccion> {
  const sin = (motivo: string | null, visible = true): EstadoAccion => ({ visible, habilitada: motivo === null, motivo })
  const con = (permiso: boolean, motivo: string | null) => sin(permiso ? motivo : 'Sin permiso', permiso)
  /** Anular o reasignar: lo que impide la falta de permiso, la hora o el estado se salva con una autorización. */
  const autorizable = (permiso: boolean, motivo: string | null): EstadoAccion => {
    const porRegla = motivo !== null && (!!b?.fueraDeHora || !!b?.fueraDeEstado)
    if (permiso && !porRegla) return sin(motivo)
    if (motivo !== null && !porRegla) return sin(motivo)
    return { visible: true, habilitada: true, motivo: [permiso ? null : 'Sin permiso', porRegla ? motivo : null, 'Requiere una autorización.'].filter(Boolean).join(' · '), conAutorizacion: true }
  }

  if (!b) {
    const elija = 'Elija un boleto de la lista'
    return {
      consultar: sin(elija),
      bitacora: sin(elija),
      cancelar: con(puede.cancelar, elija),
      revertir: con(puede.cancelar, elija),
      anular: sin(elija),
      chequear: con(puede.chequear, elija),
      reasignar: sin(elija),
      correo: sin(elija),
      factura: sin(elija),
      pdf: sin(elija),
      chat: sin(elija),
    }
  }

  const enProceso = b.ventaConfirmada ? null : 'La venta todavía se está procesando'
  const sinValor = b.estado === 'anulado' || b.estado === 'reasignado' ? `El boleto está ${etiquetaEstado(b.estado).etiqueta.toLowerCase()}` : null

  return {
    consultar: sin(null),
    bitacora: sin(null),
    cancelar: con(puede.cancelar, b.acciones.cancelar),
    // Revertir es parte de cancelar (mismo permiso); el backend comprueba además que el asiento siga libre.
    revertir: con(puede.cancelar, b.acciones.revertir),
    anular: autorizable(puede.anular, b.acciones.anular),
    reasignar: autorizable(puede.reasignar, b.acciones.reasignar),
    // La estación donde sube la comprueba el backend al chequear.
    chequear: con(puede.chequear, b.acciones.chequear),
    correo: sin(enProceso ?? sinValor),
    factura: sin(enProceso ?? sinValor),
    pdf: sin(enProceso ?? sinValor),
    chat: sin(null),
  }
}

export const ACCIONES_BOLETO: AccionBoleto[] = ['consultar', 'bitacora', 'cancelar', 'revertir', 'anular', 'chequear', 'reasignar', 'correo', 'factura', 'pdf', 'chat']

export interface EstadoAccionVarios extends EstadoAccion {
  /** Los boletos a los que se aplica (los que la admiten), en el orden de la selección. */
  admiten: number[]
}

/**
 * Qué acciones admite una selección de boletos (uno o varios, también de
 * otras páginas). Cada acción se aplica a los que la admiten y los demás se
 * omiten: se habilita si al menos uno la admite, y el motivo dice a cuántos
 * se aplica. Reasignar va con todos juntos (una sola reasignación): solo si
 * todos la admiten y son de una misma venta. Con uno solo, lo mismo que
 * `disponibilidad`.
 */
export function disponibilidadVarios(boletos: readonly BoletoFila[], puede: PuedeBoleto): Record<AccionBoleto, EstadoAccionVarios> {
  if (boletos.length <= 1) {
    const d = disponibilidad(boletos[0] ?? null, puede)
    return Object.fromEntries(ACCIONES_BOLETO.map((a) => [a, { ...d[a], admiten: d[a].habilitada && boletos[0] ? [boletos[0].id] : [] }])) as Record<AccionBoleto, EstadoAccionVarios>
  }
  const porBoleto = boletos.map((b) => disponibilidad(b, puede))
  const total = boletos.length
  const deUno = (a: AccionBoleto): EstadoAccionVarios => {
    const estados = porBoleto.map((d) => d[a])
    const visible = estados.some((e) => e.visible)
    const admiten = boletos.filter((_, i) => estados[i]!.habilitada).map((b) => b.id)
    const noAdmite = estados.find((e) => !e.habilitada)?.motivo ?? null
    const no = (motivo: string): EstadoAccionVarios => ({ visible, habilitada: false, motivo, admiten: [] })
    if (!admiten.length) return no(`Ninguno de los ${total} lo admite${noAdmite ? `: ${noAdmite}` : ''}`)
    if (a === 'reasignar') {
      if (new Set(boletos.map((b) => b.ventaId)).size > 1) return no('Se reasignan juntos solo boletos de una misma venta')
      const k = total - admiten.length
      if (k) return no(`${k === 1 ? 'Uno' : k} de los ${total} no lo ${k === 1 ? 'admite' : 'admiten'}${noAdmite ? `: ${noAdmite}` : ''}`)
    }
    const omitidos = total - admiten.length
    const conAutorizacion = estados.filter((e) => e.habilitada && e.conAutorizacion).length
    const motivo = [
      omitidos ? `Se aplica a ${admiten.length} de ${total}: ${omitidos === 1 ? 'el otro no lo admite' : `los otros ${omitidos} no lo admiten`}` : null,
      conAutorizacion ? (conAutorizacion === admiten.length ? 'Requiere una autorización.' : `${conAutorizacion === 1 ? 'Uno requiere' : `${conAutorizacion} requieren`} una autorización.`) : null,
    ].filter(Boolean)
    return { visible, habilitada: true, motivo: motivo.length ? motivo.join(' · ') : null, conAutorizacion: conAutorizacion > 0, admiten }
  }
  return Object.fromEntries(ACCIONES_BOLETO.map((a) => [a, deUno(a)])) as Record<AccionBoleto, EstadoAccionVarios>
}

/**
 * Las salidas del calendario que ofrece el buscador del filtro: las de la
 * ruta fijada en la leyenda (si hay) y con todas las palabras del texto en su
 * descripción (ruta, paradas, bus, id), sin acentos ni mayúsculas.
 */
export function buscarSalidas<T extends { rutaId: number }>(salidas: readonly T[], texto: string, describir: (s: T) => string, ruta: number | null): T[] {
  const terminos = palabras(texto)
  return salidas.filter((s) => (ruta === null || s.rutaId === ruta) && terminos.every((t) => normalizar(describir(s)).includes(t)))
}

/** Las más cercanas a `ahora` primero (a igual distancia, la que viene). */
export function porCercania<T extends { fecha: string }>(salidas: T[], ahora: Date): T[] {
  const t = ahora.getTime()
  const distancia = (s: T) => Math.abs(new Date(s.fecha).getTime() - t)
  return [...salidas].sort((a, b) => distancia(a) - distancia(b) || new Date(b.fecha).getTime() - new Date(a.fecha).getTime())
}
