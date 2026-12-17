<script lang="ts">
  /**
   * Corregir el detalle de una afectación o darla por resuelta con una nota de
   * qué se hizo. Resuelta, el centinela deja de avisar y quien la reportó
   * recibe el aviso.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { Afectacion } from '#lib/dominio/afectacion/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { editar, resolver } from './api.ts'

  let { a, como, onatendida, oncerrar }: { a: Afectacion; como: 'editar' | 'resolver'; onatendida: (a: Afectacion) => void; oncerrar: () => void } = $props()

  let texto = $state(untrack(() => (como === 'editar' ? a.descripcion : '')))
  let enviando = $state(false)
  const resuelve = $derived(como === 'resolver')

  async function enviar(e: SubmitEvent) {
    e.preventDefault()
    if (enviando || (!resuelve && !texto.trim())) return
    enviando = true
    try {
      const r = resuelve ? await resolver(a.id, texto) : await editar(a.id, texto.trim())
      avisos.exito(resuelve ? `Afectación N.º ${r.id} resuelta` : `Afectación N.º ${r.id} corregida`)
      onatendida(r)
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo guardar la afectación.')
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="{resuelve ? 'Resolver' : 'Corregir'} la afectación N.º {a.id}" ancho="sm" bind:abierto={() => true, (x) => !x && !enviando && oncerrar()}>
  <form id="atender-afectacion" class="flex flex-col gap-4" onsubmit={enviar}>
    <div class="text-sm">
      <p><span class="font-semibold">{a.tipo.nombre}</span> en {a.lugar}.</p>
      {#if resuelve}<p class="mt-1 text-tinta-2 whitespace-pre-line">«{a.descripcion}»</p>{/if}
    </div>
    <Campo etiqueta={resuelve ? 'Qué se hizo (opcional)' : 'Detalle'} para="atender-texto">
      <!-- svelte-ignore a11y_autofocus -->
      <textarea id="atender-texto" class="{control} h-auto min-h-24 py-2" rows="3" maxlength="2000" autofocus placeholder={resuelve ? 'Se cambió el cabezal, se compró uno nuevo…' : undefined} bind:value={texto}></textarea>
    </Campo>
  </form>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Cancelar</Boton>
    <Boton type="submit" form="atender-afectacion" variante="principal" ocupado={enviando} disabled={!resuelve && !texto.trim()}>{resuelve ? 'Resolver' : 'Guardar'}</Boton>
  {/snippet}
</Dialogo>
