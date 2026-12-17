/** Qué se puede hacer con una salida según su estado y los permisos. Puro. */
import type { OpcionesSalidas, SalidaFila, TipoManifiesto } from '#lib/dominio/salida/types.ts'

export type AccionSalida =
  | 'ver'
  | 'bitacora'
  | 'chequear'
  | 'pausar'
  | 'reanudar'
  | 'cambiar-bus'
  | 'pasar-pasajeros'
  | `manifiesto-${TipoManifiesto}`
  | 'editar'
  | 'anular'
  | 'eliminar'

export interface ItemAccion {
  accion: AccionSalida
  etiqueta: string
  icono: string
  peligro?: boolean
}

/**
 * En grupos: mirar, operar antes de salir, manifiestos y, al final, cambiar o
 * quitar la salida. Antes de salir (programada o abordando, con bus) se
 * pausa la venta y se trasladan boletos; se chequea mientras no termine;
 * editar y anular, solo programadas; eliminar, programadas o anuladas.
 */
export function accionesDe(s: SalidaFila, puede: OpcionesSalidas['puede'] | null, conVer = true): ItemAccion[][] {
  const programada = s.estado === 'programada'
  const antesDeSalir = !!puede?.editar && !!s.bus && (programada || s.estado === 'abordando')
  const grupos: ItemAccion[][] = [
    [
      ...(conVer ? [{ accion: 'ver' as const, etiqueta: 'Ver croquis y boletos', icono: 'visibility-outline' }] : []),
      { accion: 'bitacora', etiqueta: 'Bitácora', icono: 'history' },
      ...(['programada', 'abordando', 'iniciada'].includes(s.estado) ? [{ accion: 'chequear' as const, etiqueta: 'Chequear boletos', icono: 'how-to-reg-outline' }] : []),
    ],
    antesDeSalir
      ? [
          s.ventaPausada ? { accion: 'reanudar', etiqueta: 'Reanudar la venta', icono: 'play-circle-outline' } : { accion: 'pausar', etiqueta: 'Pausar la venta', icono: 'pause-circle-outline' },
          { accion: 'cambiar-bus', etiqueta: 'Cambiar el bus', icono: 'directions-bus-outline' },
          { accion: 'pasar-pasajeros', etiqueta: 'Pasar pasajeros a otra salida', icono: 'swap-horiz' },
        ]
      : [],
    [
      { accion: 'manifiesto-interno', etiqueta: 'Manifiesto interno', icono: 'description-outline' },
      { accion: 'manifiesto-piloto', etiqueta: 'Manifiesto del piloto', icono: 'sports-motorsports-outline' },
    ],
    [
      ...(puede?.editar && programada ? [{ accion: 'editar' as const, etiqueta: 'Editar', icono: 'edit-outline' }] : []),
      ...(puede?.anular && programada ? [{ accion: 'anular' as const, etiqueta: 'Anular', icono: 'block' }] : []),
      ...(puede?.eliminar && (programada || s.estado === 'cancelada') ? [{ accion: 'eliminar' as const, etiqueta: 'Eliminar', icono: 'delete-outline', peligro: true }] : []),
    ],
  ]
  return grupos.filter((g) => g.length)
}
