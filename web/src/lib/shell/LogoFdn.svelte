<script lang="ts" module>
  let siguiente = 0

  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
  /** Los remaches de las cuatro esquinas. */
  const REMACHES = [
    [4, 4],
    [57, 4],
    [4, 25],
    [57, 25],
  ]

  /**
   * El cepillado del metal: rayitas horizontales finas, de largo y brillo
   * desparejos. El azar es fijo (siempre la misma semilla) para que el logo
   * no cambie de una carga a otra.
   */
  function cepillado(claras: boolean): string {
    let s = claras ? 17 : 29
    const azar = () => (s = (s * 16807) % 2147483647) / 2147483647
    const trazos: string[] = []
    for (let y = 0.4; y < 29; y += 0.55) {
      let x = -2 + azar() * 6
      while (x < 61) {
        const largo = 4 + azar() * 14
        if (azar() < 0.5) trazos.push(`M${x.toFixed(1)} ${(y + (azar() - 0.5) * 0.2).toFixed(2)}h${largo.toFixed(1)}`)
        x += largo + azar() * 5
      }
    }
    return trazos.join('')
  }

  const CEPILLADO_CLARO = cepillado(true)
  const CEPILLADO_OSCURO = cepillado(false)
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte estampadas sobre una placa de metal
   * cepillado, como la chapa de un bus. La luz viene de arriba a la izquierda:
   * el relieve de las letras y el borde prensado de la placa brillan por ese
   * lado y hacen sombra por el contrario. El metal tiene color propio, así que
   * la placa se ve igual en los dos temas. Letras trazadas: no dependen de que
   * cargue la fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
</script>

<svg viewBox="0 0 61 29" class={clase} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-placa"><rect width="61" height="29" rx="4" /></clipPath>
    <clipPath id="{id}-letras"><path d={LETRAS} fill-rule="evenodd" clip-rule="evenodd" /></clipPath>
    <!-- El reflejo del metal: bandas de luz y penumbra a lo ancho. -->
    <linearGradient id="{id}-metal" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="oklch(0.9 0.004 240)" />
      <stop offset="0.32" stop-color="oklch(0.74 0.006 240)" />
      <stop offset="0.5" stop-color="oklch(0.62 0.008 240)" />
      <stop offset="0.72" stop-color="oklch(0.79 0.005 240)" />
      <stop offset="1" stop-color="oklch(0.58 0.008 240)" />
    </linearGradient>
    <!-- La cara de las letras: el mismo metal, un poco más pulido. -->
    <linearGradient id="{id}-cara" gradientUnits="userSpaceOnUse" x1="0" y1="7" x2="6" y2="22">
      <stop offset="0" stop-color="oklch(0.95 0.003 240)" />
      <stop offset="0.45" stop-color="oklch(0.78 0.006 240)" />
      <stop offset="0.55" stop-color="oklch(0.7 0.007 240)" />
      <stop offset="1" stop-color="oklch(0.84 0.005 240)" />
    </linearGradient>
    <radialGradient id="{id}-remache" cx="0.35" cy="0.3" r="0.75">
      <stop offset="0" stop-color="oklch(0.97 0.002 240)" />
      <stop offset="0.6" stop-color="oklch(0.7 0.007 240)" />
      <stop offset="1" stop-color="oklch(0.45 0.01 240)" />
    </radialGradient>
  </defs>
  <g clip-path="url(#{id}-placa)">
    <rect width="61" height="29" fill="url(#{id}-metal)" />
    <path d={CEPILLADO_CLARO} stroke="white" stroke-opacity="0.35" stroke-width="0.14" />
    <path d={CEPILLADO_OSCURO} stroke="oklch(0.3 0.01 240)" stroke-opacity="0.18" stroke-width="0.14" />
    <!-- El borde prensado: un canal que hunde la orilla de la placa. -->
    <rect x="2" y="2" width="57" height="25" rx="2.6" fill="none" stroke="oklch(0.3 0.01 240)" stroke-opacity="0.45" stroke-width="0.6" />
    <rect x="2.45" y="2.45" width="57" height="25" rx="2.6" fill="none" stroke="white" stroke-opacity="0.7" stroke-width="0.5" />
    {#each REMACHES as [x, y] (`${x}-${y}`)}
      <circle cx={x + 0.25} cy={y + 0.25} r="1.05" fill="oklch(0.3 0.01 240)" opacity="0.5" />
      <circle cx={x} cy={y} r="0.95" fill="url(#{id}-remache)" />
    {/each}
    <!-- El relieve: brillo arriba a la izquierda, sombra abajo a la derecha. -->
    <g fill-rule="evenodd" transform="translate(0 -0.5)">
      <path d={LETRAS} fill="oklch(0.25 0.01 240)" opacity="0.35" transform="translate(1.1 1.1)" />
      <path d={LETRAS} fill="oklch(0.36 0.01 240)" transform="translate(0.5 0.5)" />
      <path d={LETRAS} fill="white" opacity="0.9" transform="translate(-0.4 -0.4)" />
      <path d={LETRAS} fill="url(#{id}-cara)" />
      <path d={CEPILLADO_CLARO} stroke="white" stroke-opacity="0.25" stroke-width="0.12" clip-path="url(#{id}-letras)" />
    </g>
  </g>
  <rect x="0.2" y="0.2" width="60.6" height="28.6" rx="3.8" fill="none" stroke="oklch(0.4 0.01 240)" stroke-width="0.4" />
</svg>
