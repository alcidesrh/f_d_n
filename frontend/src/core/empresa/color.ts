/**
 * Color de una empresa (`Empresa.color`, escalar `Color`): el nombre de una
 * rampa de la paleta (`core/color/rampas.ts`), así sigue sola al modo claro u
 * oscuro. El backend lo da siempre (sin elegir, el de su id).
 */
import { tono } from '@/core/color/rampas'

/** Un paso de la rampa de la empresa como variable CSS (`var(--p-orange-100)`): se invierte sola en modo oscuro. */
export const tonoEmpresa = tono
