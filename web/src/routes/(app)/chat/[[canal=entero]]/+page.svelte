<script lang="ts">
  /**
   * Mensajes: la bandeja y la conversación. Con espacio, lado a lado; en el
   * teléfono (y en la app de agencias), una u otra. La conversación abierta va
   * en la ruta (`/chat/12`), que es a donde llevan los avisos push.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import Bandeja from '#lib/chat/Bandeja.svelte'
  import Conversacion from '#lib/chat/Conversacion.svelte'
  import Detalles from '#lib/chat/Detalles.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import GrupoFormulario from '#lib/chat/GrupoFormulario.svelte'
  import NuevaConversacion from '#lib/chat/NuevaConversacion.svelte'
  import { esAppAgencia, esAppPiloto } from '#lib/dominio/apps.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  const actual = $derived(page.params.canal ? Number(page.params.canal) : null)
  const canal = $derived(actual === null ? undefined : chat.canal(actual))

  let nueva = $state(false)
  let grupoNuevo = $state(false)
  let editando = $state(false)
  let detalles = $state(false)

  /** Las apps de agencias y pilotos tienen su propio armazón, más angosto y con margen. */
  const alto = esAppAgencia() || esAppPiloto()
    ? '-mx-4 -mt-4 -mb-[calc(5rem+env(safe-area-inset-bottom))] h-[calc(100dvh-7.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]'
    : 'h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-3.5rem)]'

  const abrir = (id: number) => goto(`/chat/${id}`)

  async function conPersona(usuario: number) {
    nueva = false
    try {
      await abrir(await chat.directo(usuario))
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo abrir la conversación.')
    }
  }

  // Un canal que no está en la bandeja (recién creado por otro) se busca una
  // vez; si sigue sin estar (salí del grupo, me quitaron), se vuelve a la bandeja.
  let buscado: number | null = null
  $effect(() => {
    if (actual === null || !chat.listo || canal) return
    const id = actual
    if (buscado === id) return void goto('/chat', { replaceState: true })
    buscado = id
    void chat.refrescar(true)
  })
</script>

<div class="@container/chat flex min-h-0 {alto} border-linea lg:border-t-0">
  <div class="min-h-0 w-full flex-none border-r border-linea @3xl/chat:w-[22rem] {actual !== null ? 'hidden @3xl/chat:block' : ''}">
    <Bandeja {actual} onabrir={abrir} onpersona={conPersona} onnueva={() => (nueva = true)} />
  </div>

  <div class="min-h-0 min-w-0 flex-1 {actual === null ? 'hidden @3xl/chat:block' : ''}">
    {#if actual !== null && canal}
      {#key actual}
        <Conversacion canalId={actual} onvolver={() => goto('/chat')} onabrir={abrir} oninfo={() => (detalles = true)} />
      {/key}
    {:else if actual !== null}
      <div class="grid h-full place-items-center text-sm text-tinta-3">Abriendo la conversación…</div>
    {:else}
      <div class="grid h-full place-items-center bg-anden px-6 text-center">
        <div class="flex max-w-xs flex-col items-center gap-3">
          <Icono nombre="forum-outline" tam={40} class="text-tinta-3" />
          <p class="font-medium">Elige una conversación</p>
          <p class="text-sm text-tinta-3">O empieza una nueva con alguien de la empresa o un grupo.</p>
          <button type="button" class="mt-1 inline-flex h-9 items-center gap-2 rounded-md border border-linea-2 bg-papel px-3 text-sm hover:bg-realce" onclick={() => (nueva = true)}>
            <Icono nombre="edit-square-outline" tam={18} />Nueva conversación
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>

{#if nueva}
  <NuevaConversacion onpersona={conPersona} ongrupo={() => ((nueva = false), (grupoNuevo = true))} oncerrar={() => (nueva = false)} />
{/if}
{#if grupoNuevo}
  <GrupoFormulario onlisto={(id) => ((grupoNuevo = false), void abrir(id))} oncerrar={() => (grupoNuevo = false)} />
{/if}
{#if editando && canal}
  <GrupoFormulario {canal} onlisto={() => (editando = false)} oncerrar={() => (editando = false)} />
{/if}
{#if detalles && canal}
  <Detalles {canal} oneditar={() => ((detalles = false), (editando = true))} onsalio={() => ((detalles = false), void goto('/chat'))} oncerrar={() => (detalles = false)} />
{/if}
