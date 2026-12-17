/**
 * Los íconos que usa la página (Material Symbols, familia Outlined), compilados
 * con ella por `virtual:icono/<nombre>` (`vite.config.ts`): solo estos van en el
 * paquete. Los de la administración (el de cada enclave) van en `IconoDinamico`.
 */
import i_flecha_der from 'virtual:icono/arrow-forward'
import i_flecha_izq from 'virtual:icono/arrow-back'
import i_cambiar from 'virtual:icono/swap-horiz'
import i_cambiar_v from 'virtual:icono/swap-vert'
import i_calendario from 'virtual:icono/calendar-month-outline'
import i_reloj from 'virtual:icono/schedule-outline'
import i_bus from 'virtual:icono/directions-bus-outline'
import i_asiento from 'virtual:icono/airline-seat-recline-normal'
import i_cerrar from 'virtual:icono/close'
import i_menu from 'virtual:icono/menu'
import i_idioma from 'virtual:icono/language'
import i_abajo from 'virtual:icono/keyboard-arrow-down'
import i_arriba from 'virtual:icono/keyboard-arrow-up'
import i_izq from 'virtual:icono/chevron-left'
import i_der from 'virtual:icono/chevron-right'
import i_alerta from 'virtual:icono/warning-outline'
import i_info from 'virtual:icono/info-outline'
import i_bien from 'virtual:icono/check-circle-outline'
import i_candado from 'virtual:icono/lock-outline'
import i_tarjeta from 'virtual:icono/credit-card-outline'
import i_recibo from 'virtual:icono/receipt-long-outline'
import i_descargar from 'virtual:icono/download'
import i_abrir from 'virtual:icono/open-in-new'
import i_correo from 'virtual:icono/mail-outline'
import i_telefono from 'virtual:icono/call-outline'
import i_chat from 'virtual:icono/chat-outline'
import i_lugar from 'virtual:icono/location-on-outline'
import i_ruta from 'virtual:icono/route'
import i_buscar from 'virtual:icono/search'
import i_escudo from 'virtual:icono/verified-user-outline'
import i_boleto from 'virtual:icono/confirmation-number-outline'
import i_editar from 'virtual:icono/edit-outline'
import i_borrar from 'virtual:icono/delete-outline'
import i_mas from 'virtual:icono/add'
import i_pausa from 'virtual:icono/pause-circle-outline'
import i_agendar from 'virtual:icono/event-available-outline'
import i_temporizador from 'virtual:icono/timer-outline'
import i_paquete from 'virtual:icono/package-2-outline'
import i_estrella from 'virtual:icono/star-outline'
import i_grupo from 'virtual:icono/group-outline'
import i_moneda from 'virtual:icono/currency-exchange'
import i_ver from 'virtual:icono/visibility-outline'
import i_deshacer from 'virtual:icono/undo'
import i_enviar from 'virtual:icono/send-outline'
import i_punto from 'virtual:icono/fiber-manual-record'
import i_puerta from 'virtual:icono/door-front-outline'
import i_volante from 'virtual:icono/trip-origin'
import i_corona from 'virtual:icono/workspace-premium-outline'
import i_ida_vuelta from 'virtual:icono/sync-alt'
import i_instalar from 'virtual:icono/install-mobile'
import i_compartir_ios from 'virtual:icono/ios-share'
import i_agregar from 'virtual:icono/add-box-outline'

export const ICONOS = {
  'flecha-der': i_flecha_der,
  'flecha-izq': i_flecha_izq,
  'cambiar': i_cambiar,
  'cambiar-v': i_cambiar_v,
  'calendario': i_calendario,
  'reloj': i_reloj,
  'bus': i_bus,
  'asiento': i_asiento,
  'cerrar': i_cerrar,
  'menu': i_menu,
  'idioma': i_idioma,
  'abajo': i_abajo,
  'arriba': i_arriba,
  'izq': i_izq,
  'der': i_der,
  'alerta': i_alerta,
  'info': i_info,
  'bien': i_bien,
  'candado': i_candado,
  'tarjeta': i_tarjeta,
  'recibo': i_recibo,
  'descargar': i_descargar,
  'abrir': i_abrir,
  'correo': i_correo,
  'telefono': i_telefono,
  'chat': i_chat,
  'lugar': i_lugar,
  'ruta': i_ruta,
  'buscar': i_buscar,
  'escudo': i_escudo,
  'boleto': i_boleto,
  'editar': i_editar,
  'borrar': i_borrar,
  'mas': i_mas,
  'pausa': i_pausa,
  'agendar': i_agendar,
  'temporizador': i_temporizador,
  'paquete': i_paquete,
  'estrella': i_estrella,
  'grupo': i_grupo,
  'moneda': i_moneda,
  'ver': i_ver,
  'deshacer': i_deshacer,
  'enviar': i_enviar,
  'punto': i_punto,
  'puerta': i_puerta,
  'volante': i_volante,
  'corona': i_corona,
  'ida-vuelta': i_ida_vuelta,
  'instalar': i_instalar,
  'compartir-ios': i_compartir_ios,
  'agregar': i_agregar,
} as const

export type NombreIcono = keyof typeof ICONOS
