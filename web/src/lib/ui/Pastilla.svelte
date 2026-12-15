<script lang="ts">
  /** Un estado como pastilla de color. `severidad` es el tono del dominio (success, warn, danger…). */
  let { etiqueta, severidad = 'secondary', class: clase = '' }: { etiqueta: string; severidad?: 'success' | 'info' | 'warn' | 'danger' | 'secondary' | 'contrast'; class?: string } = $props()

  const TONOS = {
    success: 'bg-jade-suave text-jade',
    info: 'bg-realce text-tinta',
    warn: 'bg-ambar-suave text-ambar',
    danger: 'bg-rojo-suave text-rojo',
    secondary: 'bg-realce text-tinta-3',
    contrast: 'bg-tinta text-papel',
  } as const
</script>

<span class="inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap {TONOS[severidad]} {clase}">{etiqueta}</span>
