<script lang="ts">
  /** El estado de un boleto como una pastilla de color (el mismo tono en la lista y en el detalle). */
  import { etiquetaEstado } from '#lib/dominio/boleto/listado.ts'

  let { estado, class: clase = '' }: { estado: string; class?: string } = $props()

  const TONOS = {
    success: 'bg-jade-suave text-jade',
    info: 'bg-realce text-tinta',
    warn: 'bg-ambar-suave text-ambar',
    danger: 'bg-rojo-suave text-rojo',
    secondary: 'bg-realce text-tinta-3',
    contrast: 'bg-tinta text-papel',
  } as const
  const e = $derived(etiquetaEstado(estado))
</script>

<span class="inline-flex h-6 items-center rounded-full px-2.5 text-xs font-semibold whitespace-nowrap {TONOS[e.severidad]} {clase}">{e.etiqueta}</span>
