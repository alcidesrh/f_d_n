<script lang="ts" module>
  let siguiente = 0

  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
  /** Todo el bloque menos las letras: lo que queda en pie alrededor del tallado. */
  const ALREDEDOR = `M-5 -5H66V34H-5Z${LETRAS}`
  /**
   * El bisel del tallado, de la orilla hacia el fondo. Cada paso corre el metal
   * de alrededor un poco más adentro de la letra y con menos fuerza, así la
   * pared del corte se degrada como la deja un cincel.
   */
  const BISEL = [
    [1.3, 0.12],
    [1, 0.18],
    [0.75, 0.24],
    [0.5, 0.32],
    [0.3, 0.42],
  ]
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte talladas a cincel en un bloque de metal.
   * La luz viene de arriba a la izquierda: dentro de cada letra la pared de
   * arriba y de la izquierda queda en sombra y la de abajo y de la derecha
   * recibe la luz, como en un corte hundido; el canto del bloque brilla y hace
   * sombra al revés, porque sobresale. El metal tiene color propio, así que el
   * logo se ve igual en los dos temas. Letras trazadas: no dependen de que
   * cargue la fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
</script>

<svg viewBox="0 0 61 29" class={clase} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-bloque"><rect width="61" height="29" rx="3.5" /></clipPath>
    <clipPath id="{id}-letras"><path d={LETRAS} fill-rule="evenodd" clip-rule="evenodd" /></clipPath>
    <!-- La cara del bloque: metal pulido con un reflejo ancho en diagonal. -->
    <linearGradient id="{id}-metal" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="oklch(0.86 0.006 240)" />
      <stop offset="0.38" stop-color="oklch(0.7 0.008 240)" />
      <stop offset="0.52" stop-color="oklch(0.8 0.006 240)" />
      <stop offset="1" stop-color="oklch(0.56 0.01 240)" />
    </linearGradient>
    <!-- El fondo del tallado: más oscuro, la luz entra poco. -->
    <linearGradient id="{id}-fondo" gradientUnits="userSpaceOnUse" x1="10" y1="7" x2="52" y2="22">
      <stop offset="0" stop-color="oklch(0.52 0.01 240)" />
      <stop offset="1" stop-color="oklch(0.42 0.012 240)" />
    </linearGradient>
  </defs>
  <g clip-path="url(#{id}-bloque)">
    <rect width="61" height="29" fill="url(#{id}-metal)" />
    <g clip-path="url(#{id}-letras)" fill-rule="evenodd">
      <rect width="61" height="29" fill="url(#{id}-fondo)" />
      <!-- La pared en sombra: el metal de arriba a la izquierda tapa la luz. -->
      {#each BISEL as [paso, fuerza] (paso)}
        <path d={ALREDEDOR} fill="oklch(0.18 0.01 240)" opacity={fuerza + 0.08} transform="translate({paso} {paso})" />
      {/each}
      <!-- La pared iluminada: abajo a la derecha, de cara a la luz. -->
      {#each BISEL as [paso, fuerza] (paso)}
        <path d={ALREDEDOR} fill="oklch(0.97 0.003 240)" opacity={fuerza} transform="translate({-paso} {-paso})" />
      {/each}
    </g>
    <!-- El filo de las letras: una línea de brillo donde el cincel entró. -->
    <path d={LETRAS} fill="none" stroke="oklch(0.95 0.003 240)" stroke-opacity="0.55" stroke-width="0.25" stroke-linejoin="round" transform="translate(-0.12 -0.12)" />
    <!-- El canto del bloque, que sobresale: brillo arriba, sombra abajo. -->
    <rect x="0.5" y="0.5" width="60" height="28" rx="3" fill="none" stroke="white" stroke-opacity="0.65" stroke-width="0.6" />
    <rect x="1.1" y="1.1" width="60" height="28" rx="3" fill="none" stroke="oklch(0.25 0.01 240)" stroke-opacity="0.5" stroke-width="0.7" />
  </g>
  <rect x="0.2" y="0.2" width="60.6" height="28.6" rx="3.3" fill="none" stroke="oklch(0.38 0.01 240)" stroke-width="0.4" />
</svg>
