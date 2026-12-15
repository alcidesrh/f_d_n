/**
 * Registros compartidos en el chat: cómo se llama cada tipo, su ícono, a qué
 * pantalla lleva «Abrir» y qué datos se muestran. Un tipo que no está aquí
 * usa la tarjeta genérica (título y abrir en su formulario).
 */
import { etiquetaEstado as estadoBoleto } from '#lib/dominio/boleto/listado.ts'
import { slugDeEntidad } from '#lib/dominio/entidades/listado.ts'
import type { Adjunto } from './tipos.ts'

export interface TipoTarjeta {
  nombre: string
  icono: string
  destino: (a: Pick<Adjunto, 'tipo' | 'id'>) => string
}

const formulario = (a: Pick<Adjunto, 'tipo' | 'id'>) => `/form/${slugDeEntidad(a.tipo)}/${a.id}`

const TARJETAS: Record<string, Partial<TipoTarjeta> & { nombre: string; icono: string }> = {
  BoletoAsiento: { nombre: 'Boleto', icono: 'confirmation-number-outline', destino: (a) => `/boletos?id=${a.id}` },
  Salida: { nombre: 'Salida', icono: 'directions-bus-outline', destino: (a) => `/salidas?ver=${a.id}` },
  OcupacionSalida: { nombre: 'Ocupación por vendedor', icono: 'groups-outline', destino: (a) => `/salidas?ver=${a.id}` },
  DesempenoDia: { nombre: 'Desempeño del día', icono: 'insights-outline', destino: () => '/' },
  Bus: { nombre: 'Bus', icono: 'airport-shuttle-outline' },
  SolicitudAutorizacion: { nombre: 'Autorización', icono: 'verified-user-outline', destino: (a) => `/autorizaciones?id=${a.id}` },
  Afectacion: { nombre: 'Afectación', icono: 'report-outline', destino: (a) => `/afectaciones?id=${a.id}` },
  BoletoVenta: { nombre: 'Venta', icono: 'receipt-long-outline' },
  Cliente: { nombre: 'Cliente', icono: 'person-outline' },
  Piloto: { nombre: 'Piloto', icono: 'badge-outline' },
  Agencia: { nombre: 'Agencia', icono: 'storefront-outline' },
  Estacion: { nombre: 'Estación', icono: 'location-city' },
  Trayecto: { nombre: 'Trayecto', icono: 'route' },
  Empresa: { nombre: 'Empresa', icono: 'domain' },
  Factura: { nombre: 'Factura', icono: 'request-quote-outline' },
  Usuario: { nombre: 'Usuario', icono: 'account-circle-outline' },
  Enclave: { nombre: 'Enclave', icono: 'location-on-outline' },
}

/** Los que el selector de registros ofrece primero. */
export const HABITUALES = ['BoletoAsiento', 'Salida', 'BoletoVenta', 'Bus', 'Cliente', 'Piloto', 'Agencia', 'Estacion', 'Trayecto']

export function tipoTarjeta(tipo: string): TipoTarjeta {
  const propia = TARJETAS[tipo]
  return {
    nombre: propia?.nombre ?? tipo.replace(/([a-z])([A-Z])/g, '$1 $2'),
    icono: propia?.icono ?? 'description-outline',
    destino: propia?.destino ?? formulario,
  }
}

export interface FilaTarjeta {
  etiqueta: string
  valor: string
}

export interface CuerpoTarjeta {
  titulo: string
  /** Un estado corto al lado del título (boleto, salida). */
  estado: string | null
  filas: FilaTarjeta[]
  /** Ocupación de una salida: comprometidos y capacidad. */
  ocupacion: { vendidos: number; capacidad: number } | null
}

const fechaCorta = (iso: string) =>
  new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))

type Datos = Record<string, unknown>
const texto = (v: unknown) => (typeof v === 'string' && v ? v : null)
const numero = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const objeto = (v: unknown) => (v && typeof v === 'object' ? (v as Datos) : null)

function filas(pares: [string, string | null][]): FilaTarjeta[] {
  return pares.filter((p): p is [string, string] => p[1] !== null).map(([etiqueta, valor]) => ({ etiqueta, valor }))
}

const ESTADO_SALIDA: Record<string, string> = { programada: 'Programada', abordando: 'Abordando', iniciada: 'Iniciada', finalizada: 'Finalizada', cancelada: 'Cancelada' }

/** Lo que muestra la tarjeta de un registro que se puede ver; los tipos sin vista propia quedan con su título. */
export function cuerpoTarjeta(a: Adjunto): CuerpoTarjeta {
  const d: Datos = a.datos ?? { titulo: `#${a.id}` }
  const titulo = texto(d.titulo) ?? `#${a.id}`
  if (a.tipo === 'BoletoAsiento') {
    const trayecto = objeto(d.trayecto)
    const salida = objeto(d.salida)
    const vendido = [texto(d.creado) ? fechaCorta(d.creado as string) : null, texto(d.vendedor) ? `por ${d.vendedor}` : null].filter(Boolean).join(' ')
    return {
      titulo: trayecto ? `${trayecto.origen} → ${trayecto.destino}` : titulo,
      estado: texto(d.estado) ? estadoBoleto(d.estado as string).etiqueta : null,
      filas: filas([
        ['Asiento', numero(d.asiento) !== null ? String(d.asiento) : null],
        ['Salida', salida && texto(salida.fecha) ? fechaCorta(salida.fecha as string) : null],
        ['Cliente', texto(d.cliente)],
        ['Vendido', vendido || null],
      ]),
      ocupacion: null,
    }
  }
  if (a.tipo === 'Salida') {
    const bus = objeto(d.bus)
    const empresa = objeto(d.empresa)
    const resumen = objeto(d.resumen)
    const vendidos = (numero(resumen?.vendidos) ?? 0) + (numero(resumen?.reservados) ?? 0)
    const capacidad = numero(resumen?.asientos)
    return {
      titulo,
      estado: texto(d.estado) ? (ESTADO_SALIDA[d.estado as string] ?? (d.estado as string)) : null,
      filas: filas([
        ['Sale', texto(d.salida) ? fechaCorta(d.salida as string) : null],
        ['Bus', bus && texto(bus.codigo) ? (bus.codigo as string) : null],
        ['Empresa', empresa && texto(empresa.nombre) ? (empresa.nombre as string) : null],
      ]),
      ocupacion: capacidad ? { vendidos, capacidad } : null,
    }
  }
  if (a.tipo === 'Bus') {
    return {
      titulo,
      estado: null,
      filas: filas([
        ['Código', texto(d.codigo)],
        ['Empresa', texto(d.empresa)],
        ['Clase', texto(d.clase)],
        ['Asientos', numero(d.asientos) !== null ? String(d.asientos) : null],
      ]),
      ocupacion: null,
    }
  }
  return { titulo, estado: null, filas: [], ocupacion: null }
}

/** Registros agrupados por tipo, en el orden en que aparece cada uno. */
export function agruparAdjuntos(adjuntos: readonly Adjunto[]): { tipo: string; adjuntos: Adjunto[] }[] {
  const porTipo = new Map<string, Adjunto[]>()
  for (const a of adjuntos) porTipo.set(a.tipo, [...(porTipo.get(a.tipo) ?? []), a])
  return [...porTipo].map(([tipo, lista]) => ({ tipo, adjuntos: lista }))
}
