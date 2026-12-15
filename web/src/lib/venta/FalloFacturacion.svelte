<script lang="ts">
  /** La SAT o el certificador rechazó la factura: reintentar, seguir sin factura electrónica o dejarlo. */
  import type { ErrorVenta } from '#lib/dominio/venta/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'

  let { fallo, ocupado = false, consecuencia = 'La venta no quedó registrada y los asientos siguen libres.', oncancelar, onreintentar }: {
    fallo: ErrorVenta
    ocupado?: boolean
    consecuencia?: string
    oncancelar: () => void
    onreintentar: (sinFactura: boolean) => void
  } = $props()
</script>

<Dialogo titulo="La factura no se certificó" ancho="md" bind:abierto={() => true, (x) => !x && oncancelar()}>
  <div class="flex flex-col gap-3">
    <p class="rounded-md bg-rojo-suave p-3 text-rojo">{fallo.error}</p>
    <p>{consecuencia}</p>
    {#if fallo.recuperable}<p class="text-sm text-tinta-2">Parece un problema de comunicación con el certificador. Reintentar suele bastar.</p>{/if}
    {#if fallo.permiteSinFactura}<p class="text-sm text-tinta-2">También puedes registrar la venta sin factura electrónica: queda en contingencia y se factura después.</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncancelar} disabled={ocupado}>Dejarlo así</Boton>
    {#if fallo.permiteSinFactura}<Boton onclick={() => onreintentar(true)} disabled={ocupado}>Vender sin factura</Boton>{/if}
    <Boton variante="principal" icono="refresh" ocupado={ocupado} onclick={() => onreintentar(false)}>Reintentar</Boton>
  {/snippet}
</Dialogo>
