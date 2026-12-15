<script lang="ts">
  /**
   * El camino de una encomienda, de la bodega donde se recibió a las manos de
   * quien la retira: cinco pasos en orden, con el actual marcado. Una anulada
   * muestra el paso donde quedó, tachado.
   */
  import type { EstadoEncomienda } from '#lib/dominio/encomienda/types.ts'

  let { estado, class: clase = '' }: { estado: EstadoEncomienda; class?: string } = $props()

  const PASOS: Array<{ valor: EstadoEncomienda; etiqueta: string }> = [
    { valor: 'recibida', etiqueta: 'Recibida' },
    { valor: 'embarcada', etiqueta: 'Embarcada' },
    { valor: 'transito', etiqueta: 'En camino' },
    { valor: 'desembarcada', etiqueta: 'En destino' },
    { valor: 'entregada', etiqueta: 'Entregada' },
  ]
  const actual = $derived(estado === 'anulada' ? 0 : PASOS.findIndex((p) => p.valor === estado))
  const anulada = $derived(estado === 'anulada')
</script>

<ol class="grid grid-cols-5 gap-1 {clase}" aria-label="Recorrido de la encomienda">
  {#each PASOS as p, i (p.valor)}
    {@const hecho = i <= actual}
    <li class="flex flex-col gap-1.5" aria-current={i === actual ? 'step' : undefined}>
      <span class="h-1.5 rounded-full {anulada ? (i === 0 ? 'bg-rojo' : 'bg-linea') : hecho ? 'bg-jade' : 'bg-linea'}"></span>
      <span class="text-xs leading-tight {i === actual ? 'font-semibold text-tinta' : 'text-tinta-3'} {anulada && i === 0 ? 'line-through' : ''}">{p.etiqueta}</span>
    </li>
  {/each}
</ol>
