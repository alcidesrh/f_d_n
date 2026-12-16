/** Secciones de Mi cuenta, en el orden del menú. */
export const SECCIONES = [
  { id: 'perfil', titulo: 'Perfil', icono: 'person-outline', descripcion: 'Su foto y sus datos de contacto.' },
  { id: 'seguridad', titulo: 'Seguridad', icono: 'lock-outline', descripcion: 'La contraseña con la que entra.' },
  { id: 'notificaciones', titulo: 'Notificaciones', icono: 'notifications-outline', descripcion: 'Los reportes y avisos que recibe.' },
  { id: 'apariencia', titulo: 'Apariencia', icono: 'contrast', descripcion: 'Modo, color, forma, texto y animaciones, iguales en todos sus equipos.' },
] as const

export type SeccionId = (typeof SECCIONES)[number]['id']

/** La sección de `?seccion=`; la primera si falta o no existe. */
export function seccionDe(valor: unknown): SeccionId {
  return SECCIONES.find((s) => s.id === valor)?.id ?? SECCIONES[0].id
}

/** Lo que falta o sobra en el cambio de contraseña; null si se puede enviar. */
export function faltaEnClave(actual: string, nueva: string, repetida: string): string | null {
  if (!actual) return 'Escriba su contraseña actual.'
  if (!nueva) return 'Escriba la contraseña nueva.'
  if (nueva !== repetida) return 'Las contraseñas no coinciden.'
  return null
}
