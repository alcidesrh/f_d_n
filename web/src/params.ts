/**
 * Formas de los parámetros de las rutas. SvelteKit 3 los quiere pasados por
 * `defineParams`: cada uno devuelve el valor si encaja o `undefined` si no
 * (un `false` contaría como valor válido).
 */
import { defineParams } from "@sveltejs/kit/params";

/** Un número entero positivo, como el 12 de /salidas/12/traslado; sigue siendo texto. */
export const esEntero = (param: string) =>
  /^[1-9]\d*$/.test(param) ? param : undefined;

export const params = defineParams({ entero: esEntero });
