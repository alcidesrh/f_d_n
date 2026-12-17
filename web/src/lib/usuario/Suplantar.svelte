<script lang="ts">
  /**
   * «Entrar como este usuario»: solo el administrador del sistema. Pide el
   * motivo si la configuración lo exige y dice cuánto dura y qué pasa con el
   * chat. Al entrar, la app se recarga como ese usuario.
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { MOTIVO_MIN, motivoValido } from '#lib/dominio/suplantacion/reglas.ts'
  import type { ConfiguracionSuplantacion } from '#lib/dominio/suplantacion/tipos.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { fetchConfigSuplantacion, nombreDeUsuario, numeroDeUsuario, type UsuarioFila } from './api.ts'

  let { usuario, oncerrar }: { usuario: UsuarioFila; oncerrar: () => void } = $props()

  let config = $state.raw<ConfiguracionSuplantacion | null>(null)
  let motivo = $state('')
  let error = $state('')
  let entrando = $state(false)
  const nombre = $derived(nombreDeUsuario(usuario))
  const chat = $derived(config?.catalogo.chat.find((c) => c.valor === config?.chat)?.etiqueta.toLowerCase() ?? '')
  const puede = $derived(!!config?.activa && motivoValido(motivo, config.exigirMotivo))

  onMount(async () => {
    try {
      config = await fetchConfigSuplantacion()
    } catch (e) {
      error = textoDeError(e)
    }
  })

  async function entrar(e: SubmitEvent) {
    e.preventDefault()
    if (!puede || entrando) return
    entrando = true
    error = ''
    try {
      // Si sale bien, la app se recarga como el usuario y no vuelve aquí.
      await sesion.suplantar(numeroDeUsuario(usuario), motivo.trim() || null)
    } catch (err) {
      error = textoDeError(err)
      entrando = false
    }
  }
</script>

<Dialogo titulo="Entrar como este usuario" ancho="sm" bind:abierto={() => true, (v) => !v && !entrando && oncerrar()}>
  <form id="suplantar" class="flex flex-col gap-4" onsubmit={entrar}>
    <p class="text-sm"><strong>{String(usuario.username ?? '')}</strong>{#if nombre}<span class="text-tinta-2">, {nombre}</span>{/if}</p>
    {#if !config && !error}
      <div class="h-24 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    {:else if config}
      {#if !config.activa}
        <p class="rounded-md bg-ambar-suave p-3 text-sm">La suplantación está apagada en su configuración.</p>
      {/if}
      <ul class="flex list-disc flex-col gap-1 pl-5 text-sm text-tinta-2">
        <li>Verá y hará exactamente lo que puede este usuario, con sus roles y alcance.</li>
        <li>Dura {config.duracionMinutos} minutos; luego vuelve sola a su cuenta.</li>
        <li>Chat y correo: {chat}.</li>
        {#if config.avisarUsuario}<li>Al usuario le llega un aviso en su chat.</li>{/if}
        <li>Todo lo que haga queda en la bitácora a su nombre.</li>
      </ul>
      <Campo etiqueta={config.exigirMotivo ? 'Motivo' : 'Motivo (opcional)'} para="sup-motivo" ayuda={config.exigirMotivo ? `Al menos ${MOTIVO_MIN} letras. Queda en la bitácora.` : undefined}>
        <textarea id="sup-motivo" rows="2" maxlength="255" class="{control} h-auto py-2" bind:value={motivo} placeholder="Por qué entra a su cuenta"></textarea>
      </Campo>
    {/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar} disabled={entrando}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="suplantar" icono="switch-account" ocupado={entrando} disabled={!puede}>Entrar</Boton>
  {/snippet}
</Dialogo>
