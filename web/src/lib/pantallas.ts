/**
 * El catálogo de pantallas: una sola lista con el nombre, la dirección y lo
 * que exige cada una. De aquí salen el guard, los enlaces de los menús (que
 * el backend nombra por `name`) y lo que se publica en `/api/vue-routes/sync`.
 *
 * Los nombres y las direcciones son un contrato con el backend (menús,
 * enlaces de la administración, VueRoute) y con las apps móviles: no se
 * cambian. Las direcciones siguen la sintaxis de vue-router (`:id(\\d+)?`)
 * porque así las guarda el backend.
 */
import type { Exige, RecursoDeRuta } from '#lib/dominio/acceso/tipos.ts'

export type App = 'personal' | 'piloto' | 'agencia'

export interface Pantalla {
  name: string
  path: string
  titulo: string
  /** Alguna de estas capacidades; sin la clave, cualquiera con sesión. */
  capacidad?: Exige
  recurso?: RecursoDeRuta
  /** Abre sin sesión. */
  publica?: boolean
  /** Ícono de Material Symbols para la búsqueda de pantallas. */
  icono?: string
  /** La pantalla ya existe en este frontend; las demás muestran el aviso de pendiente. */
  lista?: boolean
}

const AFECTACIONES = ['afectacion.reportar', 'afectacion.reportar_flota', 'afectacion.informatica', 'afectacion.insumos', 'afectacion.instalaciones', 'afectacion.flota', 'afectacion.supervisar', 'afectacion.tipos']

export const PANTALLAS: readonly Pantalla[] = [
  { name: 'dashboard', path: '/', titulo: 'Tablero de gestión', icono: 'dashboard-outline', lista: true },
  { name: 'login', path: '/login', titulo: 'Iniciar sesión', publica: true, icono: 'login', lista: true },
  { name: 'mi-cuenta', path: '/mi-cuenta', titulo: 'Mi cuenta', icono: 'account-circle-outline', lista: true },
  { name: 'form_build', path: '/form/build', titulo: 'Constructor de formularios', capacidad: 'config.editar', icono: 'dynamic-form-outline', lista: true },
  { name: 'administracion', path: '/administracion', titulo: 'Administración', icono: 'admin-panel-settings-outline', lista: true },
  { name: 'entity-config', path: '/configuracion/entidades/:entidad', titulo: 'Configuración de entidades', capacidad: 'config.editar', icono: 'tune', lista: true },
  { name: 'metadata-publicacion', path: '/configuracion/publicacion', titulo: 'Publicación de la configuración', capacidad: 'config.editar', icono: 'publish', lista: true },
  { name: 'administracion-programador', path: '/administracion/programador', titulo: 'Programador de tareas', capacidad: 'config.editar', icono: 'schedule-outline', lista: true },
  { name: 'administracion-sincronizacion', path: '/administracion/sincronizacion', titulo: 'Migración y sincronización', capacidad: 'config.editar', icono: 'sync', lista: true },
  { name: 'administracion-sistema', path: '/administracion/sistema', titulo: 'Sistema', capacidad: 'config.editar', icono: 'memory', lista: true },
  { name: 'menu-builder', path: '/configuracion/menus', titulo: 'Menús de navegación', capacidad: 'menu.editar', icono: 'menu', lista: true },
  { name: 'acceso-roles', path: '/configuracion/roles', titulo: 'Roles', capacidad: 'iam.ver', icono: 'badge-outline', lista: true },
  { name: 'accesos', path: '/configuracion/accesos', titulo: 'Accesos', capacidad: 'iam.ver', icono: 'key-outline', lista: true },
  { name: 'configuracion-forcon', path: '/configuracion/forcon', titulo: 'Certificador FEL (Forcon)', capacidad: 'config.proveedores', icono: 'receipt-long-outline', lista: true },
  { name: 'configuracion-correo', path: '/configuracion/correo', titulo: 'Correo (MailPace)', capacidad: 'config.proveedores', icono: 'mail-outline', lista: true },
  { name: 'configuracion-cybersource', path: '/configuracion/cybersource', titulo: 'Pasarela de pago (Cybersource)', capacidad: 'config.proveedores', icono: 'credit-card-outline', lista: true },
  { name: 'configuracion-bitacora-diaria', path: '/configuracion/bitacora-diaria', titulo: 'Configuración de la bitácora diaria', capacidad: 'bitacora.configurar', icono: 'settings-outline', lista: true },
  { name: 'configuracion-suplantacion', path: '/configuracion/suplantacion', titulo: 'Suplantación de usuarios', capacidad: 'iam.suplantar', icono: 'supervisor-account-outline', lista: true },
  { name: 'bitacora-diaria', path: '/auditoria/bitacora-diaria', titulo: 'Bitácora diaria de usuarios', capacidad: 'bitacora.usuarios', icono: 'history', lista: true },
  { name: 'mensajes-predeterminados', path: '/configuracion/mensajes-predeterminados', titulo: 'Mensajes predeterminados', capacidad: 'chat.predeterminados', icono: 'quickreply-outline', lista: true },
  { name: 'acceso-usuario', path: '/configuracion/usuarios/:id(-?\\d+)/accesos', titulo: 'Accesos del usuario', capacidad: 'iam.ver', icono: 'key-outline', lista: true },
  { name: 'venta', path: '/venta', titulo: 'Venta de boletos', capacidad: 'venta.vender', icono: 'confirmation-number-outline', lista: true },
  { name: 'boletos', path: '/boletos', titulo: 'Boletos', capacidad: 'boleto.ver', icono: 'receipt-outline', lista: true },
  { name: 'encomiendas', path: '/encomiendas', titulo: 'Encomiendas', capacidad: 'encomienda.ver', icono: 'package-2-outline', lista: true },
  { name: 'encomienda-registrar', path: '/encomiendas/registrar', titulo: 'Registrar encomienda', capacidad: 'encomienda.registrar', icono: 'add-box-outline', lista: true },
  { name: 'encomienda-salida', path: '/encomiendas/salida', titulo: 'Encomiendas por salida', capacidad: 'encomienda.embarcar', icono: 'local-shipping-outline', lista: true },
  { name: 'encomienda-entregar', path: '/encomiendas/entregar', titulo: 'Entregar encomiendas', capacidad: 'encomienda.entregar', icono: 'handshake-outline', lista: true },
  { name: 'encomienda-pendientes-envio', path: '/encomiendas/pendientes-envio', titulo: 'Encomiendas pendientes de envío', capacidad: 'encomienda.ver', icono: 'pending-actions', lista: true },
  { name: 'encomienda-especiales', path: '/encomiendas/especiales', titulo: 'Encomiendas especiales', capacidad: 'encomienda.especiales', icono: 'star-outline', lista: true },
  { name: 'salidas', path: '/salidas', titulo: 'Salidas', capacidad: 'salida.ver', icono: 'departure-board-outline', lista: true },
  { name: 'ayuda', path: '/ayuda/:guia?', titulo: 'Ayuda', icono: 'help-outline', lista: true },
  { name: 'manual', path: '/manual/:id(\\d+)?', titulo: 'Manual de uso', icono: 'menu-book-outline', lista: true },
  { name: 'manual-editar', path: '/manual/editar/:id(\\d+)?', titulo: 'Editar el manual', capacidad: 'manual.editar', icono: 'edit-note', lista: true },
  { name: 'autorizaciones', path: '/autorizaciones', titulo: 'Autorizaciones', icono: 'verified-user-outline', lista: true },
  { name: 'salidas-calendario', path: '/salidas/calendario', titulo: 'Calendario de salidas', capacidad: 'salida.ver', icono: 'calendar-month-outline', lista: true },
  { name: 'rutas', path: '/rutas', titulo: 'Rutas', capacidad: 'salida.ver', icono: 'route-outline', lista: true },
  { name: 'ruta', path: '/rutas/:id(nueva|\\d+)', titulo: 'Ruta', capacidad: 'salida.ver', icono: 'route-outline', lista: true },
  { name: 'tarifas-mapa', path: '/tarifas/mapa', titulo: 'Tarifas en el mapa', capacidad: 'salida.ver', icono: 'map-outline', lista: true },
  { name: 'seguimiento', path: '/seguimiento', titulo: 'Buses en recorrido', capacidad: 'salida.ver', icono: 'share-location', lista: true },
  { name: 'flota-mantenimiento', path: '/flota/mantenimiento', titulo: 'Mantenimiento de flota', capacidad: 'orden_mantenimiento.ver', icono: 'build-outline', lista: true },
  { name: 'afectaciones', path: '/afectaciones', titulo: 'Afectaciones', capacidad: AFECTACIONES, icono: 'report-outline', lista: true },
  { name: 'pilotos-app', path: '/pilotos/app', titulo: 'App de pilotos', capacidad: ['piloto.ver', 'piloto.logistica', 'piloto.administracion'], icono: 'mobile-outline', lista: true },
  { name: 'piloto', path: '/piloto', titulo: 'Avisos', capacidad: 'piloto.app', icono: 'notifications-outline', lista: true },
  { name: 'piloto-reportar', path: '/piloto/reportar', titulo: 'Reportar afectación', capacidad: 'piloto.app', icono: 'report-outline', lista: true },
  { name: 'piloto-salidas', path: '/piloto/salidas', titulo: 'Mis salidas', capacidad: 'piloto.app', icono: 'calendar-month-outline', lista: true },
  { name: 'agencia', path: '/agencia', titulo: 'Vender', capacidad: 'venta.vender', icono: 'confirmation-number-outline', lista: true },
  { name: 'agencia-rutas', path: '/agencia/rutas', titulo: 'Mis rutas', capacidad: 'venta.vender', icono: 'route', lista: true },
  { name: 'agencia-asientos', path: '/agencia/asientos', titulo: 'Asientos', capacidad: 'venta.vender', icono: 'event-seat-outline', lista: true },
  { name: 'agencia-regreso', path: '/agencia/regreso', titulo: 'Regreso', capacidad: 'venta.vender', icono: 'u-turn-left', lista: true },
  { name: 'agencia-detalle', path: '/agencia/detalle', titulo: 'Detalle de la compra', capacidad: 'venta.vender', icono: 'shopping-cart-outline', lista: true },
  { name: 'agencia-resultado', path: '/agencia/resultado', titulo: 'Venta', capacidad: 'venta.vender', icono: 'check-circle-outline', lista: true },
  { name: 'agencia-ventas', path: '/agencia/ventas', titulo: 'Ventas', capacidad: 'venta.vender', icono: 'point-of-sale', lista: true },
  { name: 'agencia-deposito', path: '/agencia/deposito', titulo: 'Registrar depósito', capacidad: 'agencia.depositar', icono: 'account-balance-outline', lista: true },
  { name: 'inventario', path: '/inventario', titulo: 'Inventario', capacidad: ['inventario.ver', 'inventario.mover', 'inventario.ajustar', 'inventario.articulos'], icono: 'inventory-2-outline', lista: true },
  { name: 'seguimiento-reproducir', path: '/seguimiento/reproducir', titulo: 'Reproducir trayectorias GPS', capacidad: 'salida.ver', icono: 'replay', lista: true },
  { name: 'salidas-programar', path: '/salidas/programar', titulo: 'Programar salidas', capacidad: 'salida.crear', icono: 'event-repeat-outline', lista: true },
  { name: 'salida-traslado', path: '/salidas/:id(\\d+)/traslado', titulo: 'Traslado de boletos', capacidad: 'salida.editar', icono: 'swap-horiz', lista: true },
  { name: 'salidas-chequeo', path: '/salidas/chequeo', titulo: 'Chequear boletos por salida', capacidad: ['boleto.chequear', 'salida.abordar', 'salida.iniciar', 'salida.finalizar'], icono: 'fact-check-outline', lista: true },
  { name: 'agencia-depositos-registrar', path: '/agencias/depositos/registrar', titulo: 'Registrar depósito de agencia', capacidad: 'agencia.depositar', icono: 'savings-outline', lista: true },
  { name: 'agencia-depositos', path: '/agencias/depositos', titulo: 'Depósitos de agencia', capacidad: ['agencia.depositar', 'agencia.acreditar'], icono: 'account-balance-outline', lista: true },
  { name: 'agencia-saldos', path: '/agencias/saldos', titulo: 'Saldos de agencia', capacidad: ['agencia.depositar', 'agencia.acreditar'], icono: 'account-balance-wallet-outline', lista: true },
  { name: 'reporte-cuadre-venta-boletos', path: '/reporte/cuadre-venta-boletos', titulo: 'Cuadre de venta de boletos', capacidad: 'reporte.ventas', icono: 'summarize-outline', lista: true },
  { name: 'reporte-detalle-factura-boletos', path: '/reporte/detalle-factura-boletos', titulo: 'Detalle de factura de boletos', capacidad: 'reporte.ventas', icono: 'summarize-outline', lista: true },
  { name: 'reporte-cuadre-voucher', path: '/reporte/cuadre-voucher', titulo: 'Cuadre de voucher', capacidad: 'reporte.ventas', icono: 'summarize-outline', lista: true },
  { name: 'reporte-boleto-manifiesto-interno', path: '/reporte/boleto-manifiesto-interno', titulo: 'Manifiesto interno de boletos', capacidad: 'salida.ver', icono: 'list-alt-outline', lista: true },
  { name: 'reporte-boleto-manifiesto-piloto', path: '/reporte/boleto-manifiesto-piloto', titulo: 'Manifiesto de boletos para el piloto', capacidad: 'salida.ver', icono: 'list-alt-outline', lista: true },
  { name: 'reporte-encomienda-manifiesto', path: '/reporte/encomienda-manifiesto', titulo: 'Manifiesto de encomiendas', capacidad: ['reporte.encomiendas', 'encomienda.ver'], icono: 'list-alt-outline', lista: true },
  { name: 'reporte-encomienda-cuadre', path: '/reporte/encomienda-cuadre', titulo: 'Cuadre de encomiendas', capacidad: 'reporte.encomiendas', icono: 'summarize-outline', lista: true },
  { name: 'reporte-encomienda-detalle-factura', path: '/reporte/encomienda-detalle-factura', titulo: 'Detalle de factura de encomiendas', capacidad: 'reporte.encomiendas', icono: 'summarize-outline', lista: true },
  { name: 'reporte-encomienda-detalle-general', path: '/reporte/encomienda-detalle-general', titulo: 'Detalle general de encomiendas', capacidad: ['reporte.encomiendas', 'encomienda.ver'], icono: 'summarize-outline', lista: true },
  { name: 'reporte-encomienda-guia-interna', path: '/reporte/encomienda-guia-interna', titulo: 'Detalle de guías internas', capacidad: 'reporte.encomiendas', icono: 'summarize-outline', lista: true },
  { name: 'reporte-encomienda-pendientes-entrega', path: '/reporte/encomienda-pendientes-entrega', titulo: 'Encomiendas pendientes de entregar', capacidad: ['reporte.encomiendas', 'encomienda.ver'], icono: 'summarize-outline', lista: true },
  { name: 'venta-en-linea', path: '/venta-en-linea', titulo: 'Venta en línea (página web)', capacidad: 'pagina.administrar', icono: 'language', lista: true },
  { name: 'transacciones-tarjeta', path: '/pagos/transacciones', titulo: 'Transacciones con tarjeta', capacidad: 'pago.ver', icono: 'credit-card-outline', lista: true },
  { name: 'cobros-por-enlace', path: '/pagos/enlaces', titulo: 'Cobros por enlace', capacidad: 'pago.enlace', icono: 'link', lista: true },
  { name: 'chat', path: '/chat/:canal(\\d+)?', titulo: 'Mensajes', icono: 'chat-outline', lista: true },
  { name: 'correo', path: '/correo/:correo(\\d+)?', titulo: 'Correo', icono: 'mail-outline', lista: true },
  { name: 'entity-list', path: '/lista/:entity?', titulo: 'Lista', recurso: { parametro: 'entity', operacion: 'ver', selector: 'config.editar' }, icono: 'list', lista: true },
  { name: 'entity-form', path: '/form/:entity/:id?', titulo: 'Formulario', recurso: { parametro: 'entity', operacion: 'editar', registro: 'id' }, icono: 'edit-outline', lista: true },
]

const porNombre = new Map(PANTALLAS.map((p) => [p.name, p]))

export const pantalla = (name: string): Pantalla | undefined => porNombre.get(name)

interface Segmento {
  literal?: string
  param?: string
  regex?: string
  opcional?: boolean
}

const SEGMENTO = /^:(\w+)(?:\((.+)\))?(\?)?$/

function segmentos(path: string): Segmento[] {
  return path
    .split('/')
    .filter(Boolean)
    .map((s) => {
      const m = SEGMENTO.exec(s)
      return m ? { param: m[1], regex: m[2], opcional: m[3] === '?' } : { literal: s }
    })
}

const compiladas = PANTALLAS.map((p) => {
  const partes = segmentos(p.path)
  const fuente = partes
    .map((s) => (s.literal !== undefined ? `/${s.literal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}` : s.opcional ? `(?:/(${s.regex ?? '[^/]+'}))?` : `/(${s.regex ?? '[^/]+'})`))
    .join('')
  return { pantalla: p, regex: new RegExp(`^${fuente || '/'}/?$`), params: partes.filter((s) => s.param).map((s) => s.param!) }
})

export interface Coincidencia {
  pantalla: Pantalla
  params: Record<string, string>
}

/** La pantalla de una dirección (sin query). Las fijas ganan a las que tienen parámetros. */
export function resolver(pathname: string): Coincidencia | null {
  const candidatas = compiladas
    .map((c) => ({ c, m: c.regex.exec(pathname) }))
    .filter((x) => x.m)
    .sort((a, b) => Number(a.c.params.length > 0) - Number(b.c.params.length > 0))
  const mejor = candidatas[0]
  if (!mejor) return null
  const params: Record<string, string> = {}
  mejor.c.params.forEach((nombre, i) => {
    const v = mejor.m![i + 1]
    if (v !== undefined) params[nombre] = decodeURIComponent(v)
  })
  return { pantalla: mejor.c.pantalla, params }
}

/** La dirección de una pantalla por su nombre (`null` si no existe o falta un parámetro obligatorio). */
export function enlace(name: string, params: Record<string, unknown> = {}, query?: Record<string, string>): string | null {
  const p = porNombre.get(name)
  if (!p) return null
  let falta = false
  const camino = segmentos(p.path)
    .map((s) => {
      if (s.literal !== undefined) return s.literal
      const v = params[s.param!]
      if (v === undefined || v === null || v === '') {
        if (!s.opcional) falta = true
        return null
      }
      return encodeURIComponent(String(v))
    })
    .filter((x) => x !== null)
    .join('/')
  if (falta) return null
  const q = query && Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''
  return `/${camino}${q}`
}

/** El catálogo como lo pide `POST /api/vue-routes/sync` (`VueRouteDTO`). */
export function rutasParaSincronizar() {
  return PANTALLAS.map((p) => ({
    name: p.name,
    path: p.path,
    ...(p.capacidad !== undefined ? { capacidad: typeof p.capacidad === 'string' ? [p.capacidad] : [...p.capacidad] } : {}),
    ...(p.recurso ? { recurso: { ...p.recurso } } : {}),
  }))
}

/** Lo que el guard le pasa a `puedeEntrar`. */
export const destino = (c: Coincidencia) => ({
  params: c.params,
  meta: { capacidad: c.pantalla.capacidad, recurso: c.pantalla.recurso },
})
