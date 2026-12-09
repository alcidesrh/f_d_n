/** Contratos de la gestión de salidas (`/api/gestion-salidas/*`, ADR-024). */
import type { ElementoCroquis } from '@/core/croquis/types'
import type { AsientoOcupado, Importe, RutaVenta } from '@/core/venta/types'

export type EstadoSalida = 'programada' | 'abordando' | 'iniciada' | 'finalizada' | 'cancelada'

/** Ruta con paradas que recorre el bus (ADR-030). */
export interface RutaOpcion {
  id: number
  /** Para mostrar: el nombre de la ruta (o `Origen → Destino`). */
  nombre: string
  origen: string | null
  destino: string | null
  /** Cuántas paradas tiene, contando origen y destino. */
  paradas: number
  /** Minutos hasta la última parada (la clase de bus más lenta); null si no se conoce. */
  duracionMinutos: number | null
  /** Minutos hasta la última parada sin clase de bus (los generales, o la más lenta si no hay). */
  duracionGeneral?: number | null
  /** Clases de bus con minutos propios: id de clase → minutos hasta la última parada. */
  duracionPorClase?: Record<string, number>
}

export interface BusOpcion {
  id: number
  codigo: string
  matricula: string | null
  empresaId: number | null
  /** Molde de su distribución (ADR-027). */
  croquisId: number | null
  /** Clase de bus (Económica, Platino…). */
  claseId: number | null
  /** `vencido`: tiene un plan de mantenimiento vencido (ADR-065). Solo en las opciones para programar. */
  mantenimiento?: string | null
}

/** Molde de croquis (ADR-027): la distribución que comparten varios buses. */
export interface CroquisMolde {
  id: number
  asientos: number
  asientosB: number
  plantas: number
  elementos: ElementoCroquis[]
  /** Buses visibles con este croquis. */
  buses: number
}

export interface Opcion {
  id: number
  nombre: string
}

/** Empresa de los filtros, con su color (`Empresa.color`, una rampa de la paleta). */
export interface EmpresaOpcion extends Opcion {
  color: string
}

export interface OpcionesSalidas {
  empresas: EmpresaOpcion[]
  /** Empresa del usuario; null = puede elegirla en el programador para filtrar distribuciones y buses. */
  miEmpresaId: number | null
  buses: BusOpcion[]
  /** Moldes y clases de los buses visibles: filtros para elegir un bus compatible. */
  croquis: CroquisMolde[]
  clases: Opcion[]
  puede: { crear: boolean; editar: boolean; anular: boolean; eliminar: boolean }
}

export interface SalidaFila {
  id: number
  /** ISO con zona */
  fecha: string
  estado: EstadoSalida
  /** Programada y ya debió salir. */
  atrasada: boolean
  ruta: RutaOpcion
  bus: BusOpcion | null
  empresa: Opcion | null
  /** Asientos comprometidos: boletos vivos + reservas web vigentes. */
  vendidos: number
  capacidad: number | null
  /** No se ofrece ni se vende en estaciones, agencias ni la página web (ADR-080). */
  ventaPausada: boolean
}

export interface PaginaSalidas {
  items: SalidaFila[]
  total: number
  pagina: number
  porPagina: number
  porEstado: Partial<Record<EstadoSalida, number>>
}

/** Referencia corta de una salida en mensajes y resultados. */
export interface SalidaRef {
  id: number | null
  fecha: string
  ruta: string
  bus: string | null
}

/** Una hora del programador: la distribución de asientos (para elegir el bus) y el bus (ADR-031). */
export interface Momento {
  /** `HH:MM` */
  hora: string
  croquisId: number | null
  busId: number | null
}

export interface MomentoPayload {
  hora: string
  busId: number
}

export interface ProgramacionPayload {
  rutaId: number
  momentos: MomentoPayload[]
  /** `AAAA-MM-DD` */
  desde: string
  hasta: string | null
  intervaloDias: number
  guardarComo?: string
}

export type EstadoPlan = 'nueva' | 'existe' | 'conflicto' | 'pasada'

export interface ItemPlan {
  fecha: string
  busId: number
  bus: string
  estado: EstadoPlan
  choque: SalidaRef | null
  /** Solo en el resultado de crear: el id de la salida creada (las `nueva`). */
  id?: number | null
}

export interface VistaPrevia {
  items: ItemPlan[]
  resumen: Record<EstadoPlan | 'total', number>
}

export interface ResultadoProgramacion {
  creadas: number
  /** El plan tal como se aplicó, en el orden de la vista previa: las creadas con su `id`. */
  items: ItemPlan[]
  resumen: VistaPrevia['resumen']
  /** Las que no se crearon: ya existían antes de crear, chocaban o ya pasaron. */
  omitidas: ItemPlan[]
  esquema: Esquema | null
}

export interface Esquema {
  id: number
  nombre: string
  ruta: RutaOpcion
  intervaloDias: number
  momentos: Array<{ hora: string; busId: number; bus: string }>
  /** Lo despliega el programador de tareas hasta `horizonteDias` adelante (ADR-044). */
  automatico: boolean
  horizonteDias: number
  /** `AAAA-MM-DD`: el día desde el que se cuenta el intervalo. */
  ancla: string | null
  /** `AAAA-MM-DD`: el último día ya desplegado; lo de antes no se vuelve a crear. */
  programadoHasta: string | null
  /** El programador se detuvo (ruta inactiva, un bus de otra empresa) hasta que se guarde de nuevo. */
  pausadoMotivo: string | null
  pausadoEn: string | null
  actualizadoEn: string
  actualizadoPor: string | null
}

export interface EsquemaPayload {
  nombre: string
  rutaId: number
  intervaloDias: number
  momentos: MomentoPayload[]
  /** Sin estos, el esquema conserva los que tenía. */
  automatico?: boolean
  horizonteDias?: number
  ancla?: string | null
}

export interface Propagacion {
  salida: SalidaRef
  vendidos: number
  identicas: number
  identicasConAsientos: number
  ultima: string | null
}

export type MotivoOmision = 'asientos' | 'conflicto' | 'historial' | 'otro_croquis' | 'estado' | 'alcance'

export interface ResultadoOperacion {
  aplicadas: SalidaRef[]
  omitidas: Array<SalidaRef & { motivo: MotivoOmision; asientos?: number; choque?: SalidaRef }>
}

export interface CambioSalida {
  rutaId?: number
  /** Con asientos vendidos, solo por uno de la misma distribución (ADR-031). */
  busId?: number
  /** `AAAA-MM-DDTHH:MM` local */
  fecha?: string
  propagar: boolean
}

export type TipoManifiesto = 'interno' | 'piloto' | 'boleto'

export interface ResumenClase {
  clase: 'A' | 'B'
  asientos: number
  vendidos: number
  reservados: number
}

/** Qué se vendió: asientos (no boletos) por canal; cortesías y vouchers van aparte. */
export interface ResumenSalida {
  clases: ResumenClase[]
  asientos: number
  vendidos: number
  reservados: number
  canales: { estacion: number; agencia: number; web: number; cortesia: number; voucher: number }
  /** Boletos vivos por estado (`emitido`, `chequeado`, `transito`, `finalizado`). */
  boletosPorEstado: Partial<Record<string, number>>
  /** Lo cobrado (sin cortesías ni vouchers); null si no hay boletos. */
  ingresos: Importe | null
}

/** Costo de combustible de una salida (ADR-073): solo combustible, en quetzales por galón. */
export interface CostoCombustible {
  kilometros: number | null
  rendimientoKmGal: number | null
  galones: number | null
  precioGalon: number | null
  /** Día del precio que se usó (`AAAA-MM-DD`). */
  precioFecha: string | null
  /** El precio es de otro día: el último anterior al de la salida. */
  precioEstimado: boolean
  moneda: string
  costo: number | null
  combustible: 'diesel' | 'regular' | 'superior' | null
  /** Por qué no hay costo: sin bus, la ruta sin km o sin precio. */
  motivo: 'sin_bus' | 'ruta_sin_km' | 'sin_precio' | null
}

/** `GET /gestion-salidas/{id}/detalle`: lo que muestra "Ver". */
export interface DetalleSalida {
  id: number
  /** ISO con zona */
  salida: string
  estado: EstadoSalida
  empresa: Opcion | null
  bus: { id: number; codigo: string; gama: string | null } | null
  ruta: RutaVenta
  croquis: ElementoCroquis[]
  /** Asientos ocupados para el viaje completo (los libres no aparecen). */
  ocupados: AsientoOcupado[]
  /** Piloto y copiloto del bus (`N/D` si falta). */
  pilotos: string[]
  /** No se ofrece ni se vende en ningún canal (ADR-080). */
  ventaPausada: boolean
  /** Quien la programó; null en las migradas del legado. */
  creadaPor: string | null
  creadaEn: string | null
  resumen: ResumenSalida
  costoCombustible: CostoCombustible
  boletos: BoletosSalida
}

/** Un boleto en "Ver" una salida. */
export interface BoletoSalida {
  id: number
  asiento: number
  /** Quien lo vendió; no viene en los de la página web. */
  usuario?: string | null
  cliente: string | null
  /** ISO con zona; en uno reasignado, cuando se reasignó. */
  creado: string | null
  /** Solo en los vendidos por agencia. */
  agencia?: string | null
  /** Solo en los reasignados: la salida de la que vino o a la que se fue. */
  salida?: { id: number; fecha: string }
}

/** Boletos de una salida agrupados (`App\Salida\BoletosSalida`). */
export interface BoletosSalida {
  /** Los que ocupan asiento. */
  vigentes: {
    estaciones: { estacion: string; facturados: BoletoSalida[]; cortesia: BoletoSalida[]; voucher: BoletoSalida[] }[]
    web: BoletoSalida[]
    agencias: BoletoSalida[]
  }
  /** Vinieron de otra salida (`recibidos`) o se fueron a otra (`enviados`). */
  reasignados: { recibidos: BoletoSalida[]; enviados: BoletoSalida[] }
  anulados: BoletoSalida[]
}

/** Una salida en el calendario (`GET /gestion-salidas/calendario`): compacta, con ids en lugar de objetos. */
export interface SalidaCalendario {
  id: number
  /** ISO con zona */
  fecha: string
  /** Llegada estimada a la última parada (según la clase del bus); null si la ruta no tiene duración. */
  llegada: string | null
  estado: EstadoSalida
  /** Programada y ya debió salir. */
  atrasada: boolean
  rutaId: number
  busId: number | null
  empresaId: number | null
  /** Asientos comprometidos: boletos vivos + reservas web vigentes. */
  vendidos: number
  capacidad: number | null
}

/** Ruta que aparece en el calendario. */
export interface RutaCalendario {
  id: number
  nombre: string
  origen: string | null
  destino: string | null
  /** Siglas de las puntas (GUA, SEP). */
  origenAlias: string | null
  destinoAlias: string | null
  paradas: number
}

export interface Calendario {
  /** `AAAA-MM-DD` */
  desde: string
  hasta: string
  items: SalidaCalendario[]
  rutas: RutaCalendario[]
  /** Del rango y el resto del filtro, sin contar el estado. */
  porEstado: Partial<Record<EstadoSalida, number>>
  /** Había más salidas de las que se devuelven. */
  truncado: boolean
}
