<script lang="ts">
  /**
   * Una operación bloqueada que se puede hacer con una autorización: qué se
   * bloqueó, qué se pide y el motivo. Lo resuelve quien aprueba en esa empresa
   * o estación; aprobada, se repite la operación.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { solicitar } from './api.ts'
  import { autorizaciones } from './estado.svelte.ts'
  import { DISPENSAS, queSePide } from './reglas.ts'

  const ofrecida = $derived(autorizaciones.ofrecida)
  const a = $derived(ofrecida?.autorizable ?? null)
  let motivo = $state('')
  let enviando = $state(false)

  $effect(() => {
    void ofrecida
    motivo = ''
  })

  async function enviar() {
    if (!a) return
    enviando = true
    try {
      const s = await solicitar(a, motivo.trim())
      avisos.exito(`Autorización #${s.id} pedida. Te avisamos por el chat cuando la resuelvan.`)
      autorizaciones.alAvisar()
      autorizaciones.cerrar()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo bind:abierto={() => !!autorizaciones.ofrecida, (v) => !v && autorizaciones.cerrar()} titulo="Pedir autorización" ancho="md">
  {#if ofrecida && a}
    <div class="flex flex-col gap-4">
      <div class="flex gap-3 rounded-md bg-ambar-suave p-3">
        <Icono nombre={DISPENSAS[a.dispensa]?.icono ?? 'block'} class="text-ambar" />
        <div class="flex flex-col gap-0.5">
          <strong>{ofrecida.mensaje}</strong>
          <span class="text-sm text-tinta-2">{DISPENSAS[a.dispensa]?.explicacion}</span>
        </div>
      </div>
      <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">
        <dt class="text-tinta-3">Se pide</dt>
        <dd>{queSePide(a)}</dd>
        <dt class="text-tinta-3">Regla</dt>
        <dd>{a.dispensaNombre}</dd>
        {#if a.sujeto === 'boletos'}
          <dt class="text-tinta-3">{a.ids.length === 1 ? 'Boleto' : 'Boletos'}</dt>
          <dd>{a.ids.join(', ')}</dd>
        {:else if a.sujeto === 'encomiendas'}
          <dt class="text-tinta-3">{a.ids.length === 1 ? 'Encomienda' : 'Encomiendas'}</dt>
          <dd>{a.ids.join(', ')}</dd>
        {/if}
      </dl>
      {#if a.pendiente}
        <p class="rounded-md bg-realce p-3 text-sm">
          Ya pediste la autorización #{a.pendiente} para esto; espera a que la resuelvan.
          <a class="font-medium text-jade underline" href={enlace('autorizaciones', {}, { id: String(a.pendiente) })} onclick={() => autorizaciones.cerrar()}>Ver la solicitud</a>
        </p>
      {:else}
        <label class="flex flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Motivo</span>
          <!-- svelte-ignore a11y_autofocus -->
          <textarea bind:value={motivo} rows="3" maxlength="500" class="{control} h-auto py-2" placeholder="Por qué hace falta, p. ej. «El pasajero perdió el bus por un accidente en la ruta»" autofocus></textarea>
        </label>
        <p class="text-sm text-tinta-3">Aprobada, repite la operación: la autorización se usa una vez y vence en 24 horas.</p>
      {/if}
    </div>
  {/if}
  {#snippet pie()}
    <Boton variante="quieto" onclick={() => autorizaciones.cerrar()}>Cancelar</Boton>
    {#if !a?.pendiente}
      <Boton variante="principal" icono="send" disabled={!motivo.trim()} ocupado={enviando} onclick={enviar}>Pedir autorización</Boton>
    {/if}
  {/snippet}
</Dialogo>
