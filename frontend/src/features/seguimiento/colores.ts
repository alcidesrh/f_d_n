import { colorDeRampa } from '@/shared/mapa/capas'

/**
 * Cada empresa en su color (`Empresa.color`, una rampa de la paleta; sin
 * elegir, el backend da el de su id), en el paso `PASO`: en el DOM, su
 * variable (sigue al modo claro u oscuro); en el mapa, que no lee variables,
 * su valor en el elemento del mapa.
 */
const PASO = 600

export const colorEmpresa = (color: string): string => `var(--p-${color}-${PASO})`

/** Un paso más alto que `PASO` la oscurece (en modo oscuro, la aclara): la raya fina de una trayectoria resalta más sobre el mapa. */
export const colorEmpresaEnMapa = (el: Element | null, color: string, paso = PASO): string => colorDeRampa(el, color, paso)

/** `#rrggbb` mezclado con negro (`cuanto` de 0 a 1): la raya fina de una trayectoria resalta más sobre el mapa. */
export const oscurecer = (hex: string, cuanto: number): string =>
  '#' +
  [1, 3, 5]
    .map((i) =>
      Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - cuanto))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')

/** Los teléfonos de prueba (temporal, ADR-050): fuera de la paleta de las empresas. */
export const COLOR_TELEFONO = '#1e293b'
