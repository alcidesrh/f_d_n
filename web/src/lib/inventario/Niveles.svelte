<script lang="ts">
  /**
   * Los niveles de un artículo en un almacén: debajo del mínimo se avisa como
   * una afectación; en el punto de reorden o debajo, toca reponer; el máximo
   * es hasta dónde llenar. Vacío = sin poner (el mínimo vacío es cero).
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { cantidad, faltaEnNiveles, nivelesDe } from '#lib/dominio/inventario/reglas.ts'
  import type { Almacen, Existencia } from '#lib/dominio/inventario/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { guardarNiveles } from './api.ts'

  let { almacen, existencia, oncerrar, onguardado }: { almacen: Almacen; existencia: Existencia; oncerrar: () => void; onguardado: () => void } = $props()

  let n = $state(untrack(() => nivelesDe(existencia)))
  let enviando = $state(false)
  const falta = $derived(faltaEnNiveles(n))

  async function enviar() {
    if (falta) return
    enviando = true
    try {
      const e = await guardarNiveles(almacen.id, existencia.articulo.id, n)
      avisos.exito(`Niveles de «${e.articulo.nombre}» guardados.`)
      onguardado()
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Niveles de «{existencia.articulo.nombre}»" descripcion="En {almacen.nombre} hay {cantidad(existencia.cantidad)} {existencia.articulo.unidad}." ancho="sm" bind:abierto={() => true, (x) => !x && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <div class="grid grid-cols-3 gap-3">
      <Campo etiqueta="Mínimo" para="niv-min"><input id="niv-min" class="{control} tabular-nums" inputmode="decimal" bind:value={n.minimo} /></Campo>
      <Campo etiqueta="Reorden" para="niv-reorden"><input id="niv-reorden" class="{control} tabular-nums" inputmode="decimal" bind:value={n.puntoReorden} /></Campo>
      <Campo etiqueta="Máximo" para="niv-max"><input id="niv-max" class="{control} tabular-nums" inputmode="decimal" bind:value={n.maximo} /></Campo>
    </div>
    <p class="text-sm text-tinta-2">Debajo del mínimo se avisa a quien atiende el faltante. En el punto de reorden aparece en «Por reponer». Se repone hasta el máximo.</p>
    {#if falta}<p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar" role="alert">{falta}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" disabled={!!falta} ocupado={enviando} onclick={enviar}>Guardar</Boton>
  {/snippet}
</Dialogo>
