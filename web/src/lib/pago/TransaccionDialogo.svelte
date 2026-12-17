<script lang="ts">
  /** Una transacción con tarjeta en un diálogo. Las relacionadas se abren aquí mismo y «Volver» regresa a la anterior. */
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import TransaccionDetalle from './TransaccionDetalle.svelte'

  let { empresa, id, oncerrar, ondevuelto }: { empresa: number; id: string; oncerrar: () => void; ondevuelto?: () => void } = $props()

  // svelte-ignore state_referenced_locally
  let pila = $state<string[]>([id])
  const actual = $derived(pila.at(-1)!)
</script>

<Dialogo bind:abierto={() => true, (x) => !x && oncerrar()} titulo={pila.length > 1 ? 'Transacción relacionada' : 'Transacción con tarjeta'} ancho="lg">
  <div class="flex flex-col gap-4">
    {#if pila.length > 1}
      <Boton variante="quieto" tam="sm" icono="arrow-back" class="self-start" onclick={() => (pila = pila.slice(0, -1))}>Volver</Boton>
    {/if}
    {#key actual}
      <TransaccionDetalle {empresa} id={actual} onabrir={(x) => (pila = [...pila, x])} {ondevuelto} />
    {/key}
  </div>
</Dialogo>
