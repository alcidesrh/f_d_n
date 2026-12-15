<script lang="ts">
  /**
   * Suplantación de usuarios: si un administrador del sistema puede entrar
   * como otro usuario, cuánto dura, qué puede hacer en su chat y su correo, si
   * se le avisa al usuario y si hay que escribir un motivo.
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { CambiosSuplantacion, ConfiguracionSuplantacion, ModoChat } from '#lib/dominio/suplantacion/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fechaHora } from '#lib/proveedores/validar.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { fetchConfigSuplantacion, guardarConfigSuplantacion } from '#lib/usuario/api.ts'

  type Formulario = Required<CambiosSuplantacion>
  const DESCRIPCION: Record<ModoChat, string> = {
    permitir: 'Puede leer y escribir como el usuario. Queda en la bitácora.',
    lectura: 'Puede leer sus conversaciones y correos, sin escribir, sin marcarlos como leídos y sin aparecer en línea.',
    bloquear: 'No puede abrir el chat ni el correo del usuario.',
  }

  let config = $state.raw<ConfiguracionSuplantacion | null>(null)
  let f = $state<Formulario>({ activa: true, duracionMinutos: 60, chat: 'lectura', avisarUsuario: true, exigirMotivo: true })
  let error = $state('')
  let guardando = $state(false)

  const desde = (c: ConfiguracionSuplantacion): Formulario => ({ activa: c.activa, duracionMinutos: c.duracionMinutos, chat: c.chat, avisarUsuario: c.avisarUsuario, exigirMotivo: c.exigirMotivo })
  const sucio = $derived(!!config && JSON.stringify(f) !== JSON.stringify(desde(config)))
  const duracionOk = $derived(!!config && f.duracionMinutos >= config.catalogo.duracion.min && f.duracionMinutos <= config.catalogo.duracion.max)

  function aplicar(c: ConfiguracionSuplantacion) {
    config = c
    f = desde(c)
  }

  onMount(async () => {
    try {
      aplicar(await fetchConfigSuplantacion())
    } catch (e) {
      error = textoDeError(e)
    }
  })

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (!sucio || !duracionOk || guardando) return
    guardando = true
    error = ''
    try {
      aplicar(await guardarConfigSuplantacion($state.snapshot(f)))
      avisos.exito('Configuración de la suplantación guardada')
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }

  let salida = $state<string | null>(null)
  let forzar = false
  beforeNavigate((nav) => {
    if (!sucio || forzar || nav.type === 'leave' || !nav.to) return
    nav.cancel()
    salida = nav.to.url.pathname + nav.to.url.search
  })
</script>

<div class="@container mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 pt-5 pb-6 lg:px-8">
  {#if !config && error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !config}
    <div class="h-80 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else}
    <form class="flex flex-col gap-6" onsubmit={guardar}>
      <section class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-5">
        <div class="flex items-start justify-between gap-4">
          <div>
            <h2 class="font-semibold">Entrar como otro usuario</h2>
            <p class="text-sm text-tinta-2">Solo un administrador del sistema, y nunca como otro administrador del sistema. Se hace desde el listado de usuarios.</p>
          </div>
          <Interruptor activo={f.activa} oncambio={(v) => (f.activa = v)}><span class="sr-only">Permitir</span></Interruptor>
        </div>
        <fieldset class="flex flex-col gap-4 {f.activa ? '' : 'opacity-55'}" disabled={!f.activa}>
          <div class="flex flex-col gap-1.5">
            <label for="sup-duracion" class="text-sm font-medium text-tinta-2">Duración</label>
            <div class="flex items-center gap-2">
              <input id="sup-duracion" type="number" class="{control} w-28 tabular-nums" min={config.catalogo.duracion.min} max={config.catalogo.duracion.max} bind:value={f.duracionMinutos} aria-invalid={!duracionOk || undefined} />
              <span class="text-sm text-tinta-2">minutos</span>
            </div>
            <p class="text-sm {duracionOk ? 'text-tinta-3' : 'text-rojo'}">De {config.catalogo.duracion.min} a {config.catalogo.duracion.max}. No se renueva: al vencer vuelve sola a la cuenta del administrador.</p>
          </div>
          <div class="flex flex-col gap-1.5">
            <Segmentado etiqueta="Chat y correo del usuario" opciones={config.catalogo.chat.map((c) => ({ id: c.valor, nombre: c.etiqueta }))} valor={f.chat} onelegir={(v) => (f.chat = v)} />
            <p class="text-sm text-tinta-3">{DESCRIPCION[f.chat]}</p>
          </div>
        </fieldset>
      </section>

      <section class="flex flex-col gap-4" aria-labelledby="sup-transparencia">
        <h2 id="sup-transparencia" class="font-semibold">Transparencia</h2>
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="font-medium">Avisar al usuario</p>
            <p class="text-sm text-tinta-2">Le llega a su chat quién entró a su cuenta, cuándo y por qué.</p>
          </div>
          <Interruptor activo={f.avisarUsuario} oncambio={(v) => (f.avisarUsuario = v)}><span class="sr-only">Avisar al usuario</span></Interruptor>
        </div>
        <div class="flex items-start justify-between gap-4">
          <div>
            <p class="font-medium">Pedir un motivo</p>
            <p class="text-sm text-tinta-2">Hay que escribir por qué se entra. Queda en la bitácora diaria y en la de accesos del usuario.</p>
          </div>
          <Interruptor activo={f.exigirMotivo} oncambio={(v) => (f.exigirMotivo = v)}><span class="sr-only">Pedir un motivo</span></Interruptor>
        </div>
        <p class="border-l-2 border-linea-2 pl-3 text-sm text-tinta-3">Siempre, sin importar lo de arriba: cada acción hecha como el usuario queda en la bitácora diaria con el nombre de quien la hizo, y mientras dura no se puede cambiar la contraseña, los datos de la cuenta ni los accesos.</p>
      </section>

      <div class="flex flex-wrap items-center justify-between gap-3 border-t border-linea pt-4">
        <p class="text-sm text-tinta-3" aria-live="polite">
          {#if error}<span class="text-rojo">{error}</span>
          {:else if sucio}<span class="text-ambar">Hay cambios sin guardar.</span>
          {:else if config.actualizadaEn}Último cambio el {fechaHora(config.actualizadaEn)}{config.actualizadaPor ? `, por ${config.actualizadaPor}` : ''}.{/if}
        </p>
        <div class="flex gap-2">
          {#if sucio}<Boton variante="quieto" onclick={() => config && aplicar(config)} disabled={guardando}>Descartar</Boton>{/if}
          <Boton variante="principal" type="submit" icono="save-outline" ocupado={guardando} disabled={!sucio || !duracionOk}>Guardar</Boton>
        </div>
      </div>
    </form>
  {/if}
</div>

{#if salida}
  <Confirmar titulo="¿Salir sin guardar?" accion="Salir sin guardar" variante="peligro" onaceptar={() => { forzar = true; const d = salida!; salida = null; void goto(d) }} oncerrar={() => (salida = null)}>
    Los cambios de esta página se pierden.
  </Confirmar>
{/if}
