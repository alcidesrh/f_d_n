<script lang="ts">
  /** Los mensajes del formulario de contacto de la página, los más recientes primero. */
  import { textoDeError } from '#lib/api/http.ts'
  import type { MensajeContacto } from '#lib/dominio/pagina-web/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { fetchMensajes, marcarMensaje } from './api.ts'

  let { onsinleer }: { onsinleer: (n: number) => void } = $props()

  let mensajes = $state<MensajeContacto[] | null>(null)
  let ver = $state<'todos' | 'sinLeer'>('todos')
  let error = $state('')
  const visibles = $derived((mensajes ?? []).filter((m) => ver === 'todos' || !m.leido))
  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

  $effect(() => {
    fetchMensajes()
      .then((r) => {
        mensajes = r.items
        onsinleer(r.sinLeer)
      })
      .catch((e) => (error = textoDeError(e)))
  })

  async function alternar(m: MensajeContacto) {
    try {
      const r = await marcarMensaje(m.id, !m.leido)
      m.leido = r.leido
      onsinleer((mensajes ?? []).filter((x) => !x.leido).length)
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }
</script>

<div class="flex flex-col gap-4">
  <Segmentado class="self-start" etiqueta="Qué mensajes ver" opciones={[{ id: 'todos', nombre: 'Todos' }, { id: 'sinLeer', nombre: 'Sin leer' }] as const} valor={ver} onelegir={(v) => (ver = v)} />
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !mensajes}
    <div class="h-32 animate-pulse rounded-lg bg-realce"></div>
  {:else if !visibles.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">{ver === 'sinLeer' ? 'Todos los mensajes están leídos.' : 'Todavía no llegan mensajes por la página.'}</p>
  {:else}
    <ul class="flex max-w-3xl flex-col gap-3">
      {#each visibles as m (m.id)}
        <li class="relative overflow-hidden rounded-lg border border-linea bg-papel p-4 pl-5">
          {#if !m.leido}<span class="absolute inset-y-0 left-0 w-1 bg-jade"></span>{/if}
          <div class="flex flex-wrap items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="font-semibold {m.leido ? '' : 'text-tinta'}">{m.nombre} <span class="ml-1 rounded bg-realce px-1.5 py-0.5 text-xs font-normal text-tinta-2">{m.idioma}</span></p>
              <p class="mt-0.5 flex flex-wrap gap-x-3 text-xs text-tinta-3">
                <a href="mailto:{m.email}" class="text-tinta-2 underline-offset-2 hover:underline">{m.email}</a>
                {#if m.telefono}<a href="tel:{m.telefono}" class="text-tinta-2 underline-offset-2 hover:underline">{m.telefono}</a>{/if}
                <span>{fechaHora(m.creado)}</span>
              </p>
            </div>
            <Boton variante="quieto" tam="sm" icono={m.leido ? 'mark-email-unread-outline' : 'mark-email-read-outline'} onclick={() => alternar(m)}>{m.leido ? 'Marcar sin leer' : 'Marcar leído'}</Boton>
          </div>
          <p class="mt-2 text-sm whitespace-pre-line">{m.mensaje}</p>
        </li>
      {/each}
    </ul>
  {/if}
</div>
