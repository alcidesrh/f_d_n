/** Formas de los parámetros de las rutas. */
export const params = {
  /** Un número entero positivo, como el 12 de /salidas/12/traslado. */
  entero: (param: string) => /^[1-9]\d*$/.test(param),
}
