<script lang="ts">
  /**
   * Aprobar (con nota opcional) o rechazar (con motivo) una autorización.
   * Aprobada, quien la pidió repite la operación y se usa sola.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { aprobar, rechazar } from './api.ts'
  import { queSePide } from './reglas.ts'
  import type { Autorizacion } from './tipos.ts'

  let { a, como, onresuelta, oncerrar }: { a: Autorizacion; como: 'aprobar' | 'rechazar'; onresuelta: (a: Autorizacion) => void; oncerrar: () => void } = $props()

  let texto = $state('')
  let enviando = $state(false)
  const aprueba = $derived(como === 'aprobar')

  async function enviar(e: SubmitEvent) {
    e.preventDefault()
    if (enviando || (!aprueba && !texto.trim())) return
    enviando = true
    try {
      const r = aprueba ? await aprobar(a.id, texto) : await rechazar(a.id, texto.trim())
      avisos.exito(aprueba ? `Autorización N.º ${r.id} aprobada` : `Autorización N.º ${r.id} rechazada`)
      onresuelta(r)
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo resolver la autorización.')
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="{aprueba ? 'Aprobar' : 'Rechazar'} la autorización N.º {a.id}" ancho="sm" bind:abierto={() => true, (x) => !x && !enviando && oncerrar()}>
  <form id="resolver-autorizacion" class="flex flex-col gap-4" onsubmit={enviar}>
    <div class="text-sm">
      <p><span class="font-semibold">{a.solicitante.nombre}</span> pide {queSePide(a).toLowerCase()} ({a.dispensaNombre.toLowerCase()}).</p>
      <p class="mt-1 text-tinta-2">«{a.motivo}»</p>
    </div>
    <Campo etiqueta={aprueba ? 'Nota (opcional)' : 'Motivo del rechazo'} para="resolver-texto" ayuda={aprueba ? 'Sirve una sola vez y vence en 24 horas si no se usa.' : undefined}>
      <!-- svelte-ignore a11y_autofocus -->
      <textarea id="resolver-texto" class="{control} h-auto min-h-24 py-2" rows="3" maxlength="500" autofocus bind:value={texto}></textarea>
    </Campo>
  </form>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Cancelar</Boton>
    <Boton type="submit" form="resolver-autorizacion" variante={aprueba ? 'principal' : 'peligro'} ocupado={enviando} disabled={!aprueba && !texto.trim()}>{aprueba ? 'Aprobar' : 'Rechazar'}</Boton>
  {/snippet}
</Dialogo>
