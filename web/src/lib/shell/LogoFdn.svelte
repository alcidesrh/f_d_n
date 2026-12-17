<script lang="ts" module>
  let siguiente = 0

  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
  /** Todo menos las letras: sirve para pintar los filos por dentro de cada letra. */
  const ALREDEDOR = `M0 0H61V29H0Z${LETRAS}`
  /** La pared del relieve: copias corridas hacia el lado de la sombra. */
  const PARED = [0.9, 0.7, 0.5, 0.3]

  /**
   * Los tonos salen del color de la barra mezclado con negro, blanco o la
   * tinta, así el estampado es de la misma materia que la cabecera y se adapta
   * solo al tema y a la apariencia que elija cada quien.
   */
  const TONOS = [
    '--fdn-pared: color-mix(in oklch, var(--color-cabecera) 42%, black)',
    '--fdn-hondo: color-mix(in oklch, var(--color-cabecera) 50%, black)',
    '--fdn-cara-alta: color-mix(in oklch, var(--color-cabecera) 90%, white)',
    '--fdn-cara-banda: color-mix(in oklch, var(--color-cabecera) 68%, var(--color-tinta))',
    '--fdn-cara-baja: color-mix(in oklch, var(--color-cabecera) 86%, var(--color-tinta))',
  ].join(';')
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte estampadas en la propia barra de la
   * cabecera, sin chapa: las letras salen en relieve del mismo material. La luz
   * viene de arriba a la izquierda, así que el filo de arriba de cada letra
   * brilla en blanco, la pared de abajo a la derecha cae en sombra fuerte y la
   * cara tiene una franja de reflejo como el metal satinado. Letras trazadas:
   * no dependen de que cargue la fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
</script>

<svg viewBox="8 5.5 46 18.5" class={clase} style={TONOS} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-letras"><path d={LETRAS} fill-rule="evenodd" clip-rule="evenodd" /></clipPath>
    <!-- El reflejo de la cara: claro arriba, una franja oscura al medio y un rebote abajo. -->
    <linearGradient id="{id}-cara" gradientUnits="userSpaceOnUse" x1="0" y1="7.5" x2="2" y2="21.5">
      <stop offset="0" style="stop-color: var(--fdn-cara-alta)" />
      <stop offset="0.42" style="stop-color: var(--color-cabecera)" />
      <stop offset="0.5" style="stop-color: var(--fdn-cara-banda)" />
      <stop offset="0.78" style="stop-color: var(--fdn-cara-baja)" />
      <stop offset="1" style="stop-color: var(--fdn-cara-alta)" />
    </linearGradient>
    <filter id="{id}-difusa" x="-10%" y="-20%" width="120%" height="140%">
      <feGaussianBlur stdDeviation="0.6" />
    </filter>
  </defs>
  <g fill-rule="evenodd">
    <!-- La sombra que el relieve echa sobre la barra. -->
    <path d={LETRAS} fill="black" opacity="0.28" transform="translate(1.1 1.3)" filter="url(#{id}-difusa)" />
    {#each PARED as paso (paso)}
      <path d={LETRAS} style="fill: var(--fdn-pared)" transform="translate({paso} {paso})" />
    {/each}
    <path d={LETRAS} fill="url(#{id}-cara)" />
    <g clip-path="url(#{id}-letras)">
      <!-- El filo de abajo a la derecha, ya doblando hacia la sombra. -->
      <path d={ALREDEDOR} style="fill: var(--fdn-hondo)" opacity="0.55" transform="translate(-0.5 -0.5)" />
      <!-- El filo de arriba a la izquierda, de cara a la luz: el brillo. -->
      <path d={ALREDEDOR} fill="white" opacity="0.6" transform="translate(0.55 0.55)" />
      <path d={ALREDEDOR} fill="white" transform="translate(0.28 0.28)" />
    </g>
  </g>
</svg>
