<script lang="ts" module>
  let siguiente = 0

  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
  /** Todo menos las letras: la barra que queda en pie alrededor del tallado. */
  const ALREDEDOR = `M0 0H61V29H0Z${LETRAS}`
  /**
   * Las paredes del corte, de la orilla hacia el fondo: cada paso corre la
   * barra un poco más adentro de la letra y con menos fuerza, y así la pared
   * se degrada como la deja el cincel.
   */
  const SOMBRA = [
    [1.25, 0.18],
    [0.95, 0.28],
    [0.65, 0.42],
    [0.38, 0.6],
  ]
  const LUZ = [
    [0.8, 0.25],
    [0.55, 0.45],
    [0.32, 0.75],
    [0.14, 1],
  ]

  /**
   * Los tonos salen del color de la barra mezclado con negro o blanco, así el
   * tallado es de la misma materia que la cabecera y se adapta solo al tema y
   * a la apariencia que elija cada quien.
   */
  const TONOS = [
    '--fdn-hondo: color-mix(in oklch, var(--color-cabecera) 48%, black)',
    '--fdn-fondo-alto: color-mix(in oklch, var(--color-cabecera) 84%, black)',
    '--fdn-fondo-banda: color-mix(in oklch, var(--color-cabecera) 95%, black)',
    '--fdn-fondo-bajo: color-mix(in oklch, var(--color-cabecera) 76%, black)',
  ].join(';')
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte talladas a cincel en la propia barra de la
   * cabecera, sin chapa: las letras están hundidas en el mismo material. La luz
   * viene de arriba a la izquierda, así que dentro de cada letra la pared de
   * arriba y de la izquierda cae en sombra, sin oscurecer de más, y la de abajo y de la derecha
   * brilla en blanco; el fondo del corte tiene una franja de reflejo como el
   * metal pulido. Letras
   * trazadas: no dependen de que cargue la fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
</script>

<svg viewBox="8 5.5 46 18.5" class={clase} style={TONOS} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-letras"><path d={LETRAS} fill-rule="evenodd" clip-rule="evenodd" /></clipPath>
    <!-- El fondo del corte: oscuro, con una franja de reflejo cruzada. -->
    <linearGradient id="{id}-fondo" gradientUnits="userSpaceOnUse" x1="0" y1="7.5" x2="3" y2="21.5">
      <stop offset="0" style="stop-color: var(--fdn-fondo-alto)" />
      <stop offset="0.48" style="stop-color: var(--fdn-fondo-bajo)" />
      <stop offset="0.58" style="stop-color: var(--fdn-fondo-banda)" />
      <stop offset="1" style="stop-color: var(--fdn-fondo-alto)" />
    </linearGradient>
  </defs>
  <g fill-rule="evenodd">
    <g clip-path="url(#{id}-letras)">
      <rect width="61" height="29" fill="url(#{id}-fondo)" />
      <!-- La pared de arriba a la izquierda: la barra le tapa la luz. -->
      {#each SOMBRA as [paso, fuerza] (paso)}
        <path d={ALREDEDOR} style="fill: var(--fdn-hondo)" opacity={fuerza} transform="translate({paso} {paso})" />
      {/each}
      <!-- La pared de abajo a la derecha: de cara a la luz, brilla. -->
      {#each LUZ as [paso, fuerza] (paso)}
        <path d={ALREDEDOR} fill="white" opacity={fuerza} transform="translate({-paso} {-paso})" />
      {/each}
    </g>
  </g>
</svg>
