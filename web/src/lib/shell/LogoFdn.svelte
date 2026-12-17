<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte en una placa de asfalto, con una raya de carril
   * bajo cada letra. Letras trazadas (no dependen de que cargue la fuente) y colores
   * de los tokens, así que sigue al tema claro u oscuro.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()
</script>

<svg viewBox="0 0 61 29" class={clase} role="img" aria-label="FDN" {...resto}>
  <rect width="61" height="29" rx="6" fill="var(--color-asfalto)" />
  <g fill="var(--color-sobre-asfalto)">
    <path d="M10 6h11v4h-7v1.6h5v4h-5V20h-4z" />
    <path fill-rule="evenodd" d="M25 6h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5z" />
    <path d="M40 6h4l3 8V6h4v14h-4l-3-8v8h-4z" />
  </g>
  <g fill="var(--color-jade-asfalto)">
    <rect x="10" y="23" width="11" height="1.6" rx="0.8" />
    <rect x="25" y="23" width="11" height="1.6" rx="0.8" />
    <rect x="40" y="23" width="11" height="1.6" rx="0.8" />
  </g>
</svg>
