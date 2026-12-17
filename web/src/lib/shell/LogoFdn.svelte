<script lang="ts" module>
  let siguiente = 0
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte en claro y oscuro: una placa partida en
   * diagonal, oscura a la izquierda y clara a la derecha, y las letras invierten
   * su color al cruzar el corte. Usa la tinta y el papel del tema, así que en el
   * tema oscuro el logo se da vuelta solo. Letras trazadas: no dependen de que
   * cargue la fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
  /** El corte en diagonal: pasa por el centro de la D. */
  const OSCURO = 'M0 0H35L26 29H0Z'
  const CLARO = 'M35 0H61V29H26Z'
  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
</script>

<svg viewBox="0 0 61 29" class={clase} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-placa"><rect width="61" height="29" rx="6" /></clipPath>
    <clipPath id="{id}-oscuro"><path d={OSCURO} /></clipPath>
    <clipPath id="{id}-claro"><path d={CLARO} /></clipPath>
  </defs>
  <g clip-path="url(#{id}-placa)">
    <path d={OSCURO} fill="var(--color-tinta)" />
    <path d={CLARO} fill="var(--color-papel)" />
    <path d={LETRAS} fill-rule="evenodd" fill="var(--color-papel)" clip-path="url(#{id}-oscuro)" />
    <path d={LETRAS} fill-rule="evenodd" fill="var(--color-tinta)" clip-path="url(#{id}-claro)" />
  </g>
  <rect x="0.5" y="0.5" width="60" height="28" rx="5.5" fill="none" stroke="var(--color-tinta)" />
</svg>
