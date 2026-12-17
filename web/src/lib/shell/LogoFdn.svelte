<script lang="ts" module>
  let siguiente = 0

  const LETRAS = 'M10 7.5h11v4h-7v1.6h5v4h-5v4.4h-4zM25 7.5h5.5a5.5 5.5 0 0 1 5.5 5.5v3a5.5 5.5 0 0 1-5.5 5.5H25zm4 4v6h1.5a1.5 1.5 0 0 0 1.5-1.5v-3a1.5 1.5 0 0 0-1.5-1.5zM40 7.5h4l3 8v-8h4v14h-4l-3-8v8h-4z'
  /** El grosor de las letras: copias corridas hacia el lado de la sombra. */
  const CANTO = [1.6, 1.4, 1.2, 1, 0.8, 0.6, 0.4, 0.2]
  /** La sombra que las letras proyectan en el papel. */
  const PROYECTADA = [
    [3.6, 2.8],
    [2.6, 2],
  ]

  /**
   * Un rayado a mano alzada: líneas paralelas que cruzan todo el dibujo, con un
   * poco de temblor en la separación y el ángulo, como las haría un lápiz. El
   * azar es fijo (siempre la misma semilla) para que el logo no cambie.
   */
  function rayado(paso: number, grados: number, semilla: number): string {
    let s = semilla
    const azar = () => (s = (s * 16807) % 2147483647) / 2147483647
    const angulo = (grados * Math.PI) / 180
    const [nx, ny] = [-Math.sin(angulo), Math.cos(angulo)]
    const [cx, cy, radio] = [30.5, 14.5, 36]
    const trazos: string[] = []
    for (let k = -radio; k < radio; k += paso) {
      const corrido = k + (azar() - 0.5) * paso * 0.35
      const giro = angulo + (azar() - 0.5) * 0.06
      const [dx, dy] = [Math.cos(giro) * radio, Math.sin(giro) * radio]
      const [x, y] = [cx + nx * corrido, cy + ny * corrido]
      trazos.push(`M${(x - dx).toFixed(2)} ${(y - dy).toFixed(2)}L${(x + dx).toFixed(2)} ${(y + dy).toFixed(2)}`)
    }
    return trazos.join('')
  }

  const RAYADO_PROYECTADA = rayado(1.25, -45, 11)
  const RAYADO_CANTO = rayado(0.8, -45, 23)
  const CRUZADO_CANTO = rayado(0.95, 40, 37)
  const RAYADO_PENUMBRA = rayado(1.5, -60, 53)
</script>

<script lang="ts">
  /**
   * Las siglas de Fuentes del Norte en claroscuro a lápiz: las letras están
   * dibujadas con un trazo de grafito y la luz viene de arriba a la izquierda.
   * La cara de las letras queda en blanco donde le da la luz y se cubre de un
   * rayado suave hacia la N; el canto, que da la espalda a la luz, va con
   * rayado cruzado, y la sombra que proyectan en el papel, con un rayado más
   * abierto. El grafito es la tinta del tema, así que de noche el dibujo se ve
   * como tiza. Letras trazadas: no dependen de que cargue la fuente.
   */
  import type { SVGAttributes } from 'svelte/elements'

  let { class: clase = '', ...resto }: SVGAttributes<SVGSVGElement> = $props()

  const id = `logo-fdn-${++siguiente}`
</script>

<svg viewBox="0 0 61 29" class={clase} role="img" aria-label="FDN" {...resto}>
  <defs>
    <clipPath id="{id}-canto">
      {#each CANTO as paso (paso)}
        <path d={LETRAS} transform="translate({paso} {paso})" />
      {/each}
    </clipPath>
    <clipPath id="{id}-proyectada">
      {#each PROYECTADA as [x, y] (x)}
        <path d={LETRAS} transform="translate({x} {y})" />
      {/each}
    </clipPath>
    <clipPath id="{id}-cara"><path d={LETRAS} fill-rule="evenodd" clip-rule="evenodd" /></clipPath>
    <!-- La luz se apaga de la F a la N: el rayado de la cara aparece de a poco. -->
    <linearGradient id="{id}-caida" gradientUnits="userSpaceOnUse" x1="10" y1="7" x2="52" y2="22">
      <stop offset="0.2" stop-color="white" stop-opacity="0" />
      <stop offset="1" stop-color="white" />
    </linearGradient>
    <mask id="{id}-lejos"><rect width="61" height="29" fill="url(#{id}-caida)" /></mask>
    <!-- El pulso de la mano: un temblor leve en todos los trazos. -->
    <filter id="{id}-pulso" x="-5%" y="-10%" width="110%" height="120%">
      <feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="7" />
      <feDisplacementMap in="SourceGraphic" scale="0.35" xChannelSelector="R" yChannelSelector="G" />
    </filter>
  </defs>
  <g transform="translate(-1 -1.2)" stroke="var(--color-tinta)" fill="none" stroke-linecap="round" filter="url(#{id}-pulso)">
    <path d={RAYADO_PROYECTADA} clip-path="url(#{id}-proyectada)" stroke-width="0.22" stroke-opacity="0.55" />
    <g clip-path="url(#{id}-canto)">
      <path d={RAYADO_CANTO} stroke-width="0.32" stroke-opacity="0.85" />
      <path d={CRUZADO_CANTO} stroke-width="0.26" stroke-opacity="0.7" />
    </g>
    <path d={LETRAS} fill-rule="evenodd" fill="var(--color-cabecera)" stroke="none" />
    <path d={RAYADO_PENUMBRA} clip-path="url(#{id}-cara)" mask="url(#{id}-lejos)" stroke-width="0.2" stroke-opacity="0.5" />
    <path d={LETRAS} fill-rule="evenodd" stroke-width="0.45" stroke-linejoin="round" />
    <path d={LETRAS} fill-rule="evenodd" stroke-width="0.22" stroke-opacity="0.45" transform="translate(0.22 -0.14)" />
  </g>
</svg>
