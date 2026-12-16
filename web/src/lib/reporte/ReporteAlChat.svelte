<script lang="ts">
  /**
   * Mandar el reporte por el chat en vez de abrirlo. Desde una conversación
   * (`?chat=` en la dirección, lo pone «Adjuntar un reporte» del chat) va a
   * esa conversación y vuelve a ella; si no, se elige a quién con una nota.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import Destinos from '#lib/chat/Destinos.svelte'
  import { canalesDe, enviarArchivo } from '#lib/chat/enviarArchivo.ts'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'

  let { archivo, nombre, titulo, deshabilitado = false }: {
    /** Genera el PDF. */
    archivo: () => Promise<Blob>
    /** Nombre del archivo, con extensión. */
    nombre: string
    /** Cómo se llama el reporte, para el diálogo. */
    titulo: string
    deshabilitado?: boolean
  } = $props()

  const canal = $derived(Number(page.url.searchParams.get('chat')) || null)
  const conversacion = $derived(canal ? chat.canal(canal) : undefined)
  let eligiendo = $state(false)
  let enviando = $state(false)

  async function aLaConversacion() {
    enviando = true
    try {
      await enviarArchivo([canal!], await archivo(), nombre)
      avisos.exito('Reporte enviado.')
      await goto(`/chat/${canal}`)
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo enviar el reporte.')
    } finally {
      enviando = false
    }
  }

  async function aDestinos(d: { usuarios: number[]; canales: number[] }, nota: string) {
    const generado = await archivo()
    const canales = await canalesDe(d)
    await enviarArchivo(canales, generado, nombre, nota)
    avisos.exito(canales.length === 1 ? 'Reporte enviado por el chat.' : `Reporte enviado a ${canales.length} conversaciones.`)
    eligiendo = false
  }
</script>

{#if canal}
  <Boton variante="principal" icono="send" ocupado={enviando} disabled={deshabilitado} onclick={aLaConversacion}>
    {conversacion ? `Enviar a ${conversacion.nombre}` : 'Enviar al chat'}
  </Boton>
{:else}
  <Boton icono="forum-outline" disabled={deshabilitado} onclick={() => (eligiendo = true)}>Enviar por chat</Boton>
{/if}

{#if eligiendo}
  <Destinos titulo="Enviar el reporte por el chat" vista="{titulo}, en PDF" accion="Enviar" conNota onenviar={aDestinos} oncerrar={() => (eligiendo = false)} />
{/if}
