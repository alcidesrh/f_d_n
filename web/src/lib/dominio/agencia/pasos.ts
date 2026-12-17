/**
 * Los pasos de una venta en la app de agencias, para la barra de la
 * cabecera: la salida, sus asientos, el regreso (si es ida y vuelta) y el
 * cliente. Cada pantalla del flujo es un paso; el resultado y las demás
 * pestañas no son ninguno.
 */
export function pasosDeVenta(idaYVuelta: boolean): string[] {
  return idaYVuelta ? ['Salida', 'Asientos', 'Regreso', 'Cliente'] : ['Salida', 'Asientos', 'Cliente']
}

/** El índice del paso de `ruta` (con el `?tramo=` de los asientos), o null si no es del flujo. */
export function pasoDeVenta(ruta: string, tramo: string | null, idaYVuelta: boolean): number | null {
  const ultimo = pasosDeVenta(idaYVuelta).length - 1
  if (ruta === '/agencia') return 0
  if (ruta === '/agencia/asientos') return tramo === 'regreso' && idaYVuelta ? 2 : 1
  if (ruta === '/agencia/regreso') return idaYVuelta ? 2 : null
  if (ruta === '/agencia/detalle') return ultimo
  return null
}
