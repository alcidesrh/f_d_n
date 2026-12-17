<script lang="ts">
  /** Pregunta antes de un paso que no se deshace: qué pasa, en palabras, y el botón con el nombre del paso. */
  import type { Snippet } from 'svelte'
  import Boton from './Boton.svelte'
  import Dialogo from './Dialogo.svelte'

  let { titulo, accion, variante = 'principal', ocupado = false, onaceptar, oncerrar, children }: {
    titulo: string
    accion: string
    variante?: 'principal' | 'peligro'
    ocupado?: boolean
    onaceptar: () => void
    oncerrar: () => void
    children: Snippet
  } = $props()
</script>

<Dialogo {titulo} ancho="sm" bind:abierto={() => true, (x) => !x && !ocupado && oncerrar()}>
  <div class="flex flex-col gap-2 text-sm text-tinta-2">{@render children()}</div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={ocupado} onclick={oncerrar}>Volver</Boton>
    <Boton {variante} {ocupado} onclick={onaceptar}>{accion}</Boton>
  {/snippet}
</Dialogo>
