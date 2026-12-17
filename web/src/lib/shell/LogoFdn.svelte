<script lang="ts" module>
  let siguiente = 0
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte en claroscuro: las letras salen de la
   * oscuridad bajo una sola luz que viene de arriba a la izquierda. La cara de
   * las letras se apaga a medida que se aleja de la luz, el canto que da la
   * espalda a la luz queda en sombra y cada letra proyecta su sombra sobre la
   * placa. Usa el asfalto, que es oscuro en los dos temas, así que el logo se
   * ve igual de día y de noche. Letras trazadas: no dependen de que cargue la
   * fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
  /** El grosor de las letras: copias corridas hacia el lado de la sombra. */
  const CANTO = [1.5, 1.25, 1, 0.75, 0.5, 0.25]
  const SOMBRA = 'color-mix(in oklch, var(--color-asfalto) 45%, black)'
</script>

<svg viewBox="0 0 61 29" class={clase} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-placa"><rect width="61" height="29" rx="6" /></clipPath>
    <!-- El charco de luz sobre la placa. -->
    <radialGradient id="{id}-luz" cx="0.22" cy="0.12" r="0.95">
      <stop offset="0" style="stop-color: var(--color-sobre-asfalto)" stop-opacity="0.38" />
      <stop offset="0.45" style="stop-color: var(--color-sobre-asfalto)" stop-opacity="0.06" />
      <stop offset="1" stop-color="black" stop-opacity="0.45" />
    </radialGradient>
    <!-- La cara de las letras: plena cerca de la luz, en penumbra al final. -->
    <linearGradient id="{id}-cara" gradientUnits="userSpaceOnUse" x1="8" y1="5" x2="50" y2="22">
      <stop offset="0" style="stop-color: var(--color-sobre-asfalto)" />
      <stop offset="0.55" style="stop-color: var(--color-sobre-asfalto-2)" />
      <stop offset="1" style="stop-color: var(--color-sobre-asfalto-3)" stop-opacity="0.85" />
    </linearGradient>
    <!-- El borde de la placa: brilla donde le da la luz. -->
    <linearGradient id="{id}-filo" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" style="stop-color: var(--color-sobre-asfalto)" stop-opacity="0.55" />
      <stop offset="0.5" style="stop-color: var(--color-sobre-asfalto)" stop-opacity="0.08" />
      <stop offset="1" stop-color="black" stop-opacity="0.3" />
    </linearGradient>
    <filter id="{id}-difusa" x="-10%" y="-20%" width="120%" height="140%">
      <feGaussianBlur stdDeviation="0.9" />
    </filter>
  </defs>
  <g clip-path="url(#{id}-placa)">
    <rect width="61" height="29" fill="var(--color-asfalto)" />
    <rect width="61" height="29" fill="url(#{id}-luz)" />
    <g transform="translate(-1 -1)">
      <path d={LETRAS} fill-rule="evenodd" fill="black" opacity="0.55" transform="translate(3 3)" filter="url(#{id}-difusa)" />
      {#each CANTO as paso (paso)}
        <path d={LETRAS} fill-rule="evenodd" style="fill: {SOMBRA}" transform="translate({paso} {paso})" />
      {/each}
      <path d={LETRAS} fill-rule="evenodd" fill="url(#{id}-cara)" />
    </g>
  </g>
  <rect x="0.25" y="0.25" width="60.5" height="28.5" rx="5.75" fill="none" stroke="url(#{id}-filo)" stroke-width="0.5" />
</svg>
