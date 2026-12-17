<script lang="ts">
  /** Corregir los datos del comprador de una compra en línea. La factura ya emitida no cambia: «Crear factura» la vuelve a emitir con estos datos. */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { CompraWeb } from '#lib/dominio/pagina-web/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { editarComprador } from './api.ts'

  let { compra, oncerrar, onlisto }: { compra: CompraWeb; oncerrar: () => void; onlisto: (c: CompraWeb | null) => void } = $props()

  const c = untrack(() => compra.comprador)
  let nombre = $state(c.nombres ?? '')
  let apellido = $state(c.apellido ?? '')
  let email = $state(c.email ?? '')
  let telefono = $state(c.telefono ?? '')
  let nit = $state(c.nit ?? 'CF')
  let nombreFactura = $state(c.nombreFactura ?? '')
  let guardando = $state(false)
  let error = $state('')
  const listo = $derived(!!nombre.trim() && !!email.trim())
  const nulo = (v: string) => (v.trim() ? v.trim() : null)

  async function guardar(e?: Event) {
    e?.preventDefault()
    if (!listo) return
    guardando = true
    error = ''
    try {
      const r = await editarComprador(compra.id, { nombre: nombre.trim(), apellido: nulo(apellido), email: email.trim(), telefono: nulo(telefono), nit: nit.trim() || 'CF', nombreFactura: nulo(nombreFactura) })
      avisos.exito('Datos del comprador guardados')
      onlisto(r.compra)
      oncerrar()
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo="Editar la compra #{compra.id}" descripcion="La factura ya emitida no cambia. Para facturar con estos datos use «Crear factura»." ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <form id="editar-compra" class="grid grid-cols-1 gap-4 sm:grid-cols-2" onsubmit={guardar}>
    <Campo etiqueta="Nombre" para="ec-nombre"><input id="ec-nombre" class={control} bind:value={nombre} required maxlength="255" autocomplete="given-name" disabled={guardando} /></Campo>
    <Campo etiqueta="Apellido" para="ec-apellido"><input id="ec-apellido" class={control} bind:value={apellido} maxlength="50" autocomplete="family-name" disabled={guardando} /></Campo>
    <Campo etiqueta="Correo" para="ec-correo"><input id="ec-correo" type="email" inputmode="email" class={control} bind:value={email} required maxlength="50" autocomplete="email" disabled={guardando} /></Campo>
    <Campo etiqueta="Teléfono" para="ec-tel"><input id="ec-tel" type="tel" inputmode="tel" class={control} bind:value={telefono} maxlength="15" autocomplete="tel" disabled={guardando} /></Campo>
    <Campo etiqueta="NIT" para="ec-nit"><input id="ec-nit" class="{control} uppercase" bind:value={nit} maxlength="20" placeholder="CF" disabled={guardando} /></Campo>
    <Campo etiqueta="Factura a nombre de" para="ec-factura" ayuda="Vacío: el del comprador. Con otro NIT se usa el de la SAT.">
      <input id="ec-factura" class={control} bind:value={nombreFactura} maxlength="255" placeholder={nombre} disabled={guardando} />
    </Campo>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo sm:col-span-2" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="editar-compra" ocupado={guardando} disabled={!listo}>Guardar</Boton>
  {/snippet}
</Dialogo>
