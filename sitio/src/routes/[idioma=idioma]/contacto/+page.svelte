<script lang="ts">
  /** Formulario de contacto (llega al buzón de la empresa) y los otros medios. */
  import * as api from '#lib/dominio/api.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { CONTACTO } from '#lib/i18n/contenido/index.ts'
  import CabeceraPagina from '#lib/marco/CabeceraPagina.svelte'
  import Cabeza from '#lib/marco/Cabeza.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const lengua = usarIdioma()
  let nombre = $state('')
  let email = $state('')
  let telefono = $state('')
  let mensaje = $state('')
  /** Trampa para robots: oculta para las personas. */
  let web = $state('')
  let intentado = $state(false)
  let enviando = $state(false)
  let enviado = $state(false)
  let error = $state('')

  const correoValido = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s.trim())
  const fallas = $derived({
    nombre: nombre.trim() ? '' : lengua.t('contacto.faltaNombre'),
    email: correoValido(email) ? '' : lengua.t('errores.correo_invalido'),
    mensaje: mensaje.trim().length >= 5 ? '' : lengua.t('contacto.faltaMensaje'),
  })

  async function enviar(ev: SubmitEvent) {
    ev.preventDefault()
    intentado = true
    if (fallas.nombre || fallas.email || fallas.mensaje) {
      ;(ev.currentTarget as HTMLFormElement).querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
      return
    }
    enviando = true
    error = ''
    try {
      await api.contacto({
        nombre: nombre.trim(),
        email: email.trim(),
        telefono: telefono.trim() || undefined,
        mensaje: mensaje.trim(),
        idioma: lengua.idioma,
        web,
      })
      enviado = true
    } catch (e) {
      error = lengua.error(e).titulo
    } finally {
      enviando = false
    }
  }

  function otro() {
    nombre = email = telefono = mensaje = ''
    intentado = enviado = false
  }
</script>

<Cabeza pagina="contacto" ruta="contacto" indexable />
<CabeceraPagina titulo={lengua.t('contacto.titulo')} entradilla={lengua.t('contacto.intro')} />

<div class="contenedor mt-8 grid gap-12 lg:grid-cols-[minmax(0,1fr)_20rem]">
  <section class="boleto p-6 md:p-8">
    {#if enviado}
      <div class="flex flex-col items-start gap-4" role="status">
        <span class="grid size-12 place-items-center rounded-full bg-peten-suave text-peten"><Icono nombre="bien" tam={26} /></span>
        <p class="text-lg">{lengua.t('contacto.enviado')}</p>
        <button type="button" class="btn btn-linea" onclick={otro}>{lengua.t('contacto.otraVez')}</button>
      </div>
    {:else}
      <form class="grid gap-x-5 gap-y-5 md:grid-cols-2" novalidate onsubmit={enviar}>
        <div class="campo">
          <label class="etiqueta" for="c-nombre">{lengua.t('contacto.nombre')}</label>
          <input id="c-nombre" class="caja" autocomplete="name" bind:value={nombre} aria-invalid={intentado && !!fallas.nombre} aria-describedby="c-nombre-f" />
          {#if intentado && fallas.nombre}<p id="c-nombre-f" class="falla">{fallas.nombre}</p>{/if}
        </div>
        <div class="campo">
          <label class="etiqueta" for="c-email">{lengua.t('contacto.email')}</label>
          <input id="c-email" class="caja" type="email" inputmode="email" autocomplete="email" bind:value={email} aria-invalid={intentado && !!fallas.email} aria-describedby="c-email-f" />
          {#if intentado && fallas.email}<p id="c-email-f" class="falla">{fallas.email}</p>{/if}
        </div>
        <div class="campo md:col-span-2">
          <label class="etiqueta" for="c-tel">{lengua.t('contacto.telefono')}</label>
          <input id="c-tel" class="caja md:max-w-xs" type="tel" inputmode="tel" autocomplete="tel" bind:value={telefono} />
        </div>
        <div class="campo md:col-span-2">
          <label class="etiqueta" for="c-mensaje">{lengua.t('contacto.mensaje')}</label>
          <textarea id="c-mensaje" class="caja min-h-36 resize-y" rows="5" maxlength="4000" bind:value={mensaje} aria-invalid={intentado && !!fallas.mensaje} aria-describedby="c-mensaje-f"></textarea>
          {#if intentado && fallas.mensaje}<p id="c-mensaje-f" class="falla">{fallas.mensaje}</p>{/if}
        </div>
        <div class="absolute -left-[9999px]" aria-hidden="true">
          <label>Web <input type="text" tabindex="-1" autocomplete="off" bind:value={web} /></label>
        </div>
        {#if error}<p class="aviso aviso-error md:col-span-2" role="alert">{error}</p>{/if}
        <div class="md:col-span-2">
          <button type="submit" class="btn btn-flota w-full md:w-auto" disabled={enviando}>
            <Icono nombre="enviar" tam={18} />{enviando ? lengua.t('comun.cargando') : lengua.t('contacto.enviar')}
          </button>
        </div>
      </form>
    {/if}
  </section>

  <aside class="flex flex-col gap-4">
    <p class="text-grava">{lengua.t('contacto.otroMedio')}</p>
    <a href={CONTACTO.telefonoEnlace} class="flex items-center gap-3 text-lg font-semibold text-flota no-underline"><Icono nombre="telefono" /><span class="cifras">{CONTACTO.telefono}</span></a>
    <a href={CONTACTO.whatsapp} target="_blank" rel="noopener" class="flex items-center gap-3 font-medium text-flota no-underline"><Icono nombre="chat" />{lengua.t('pie.whatsapp')}</a>
    <a href={CONTACTO.facebook} target="_blank" rel="noopener" class="flex items-center gap-3 font-medium text-flota no-underline"><Icono nombre="abrir" />Facebook</a>
    <p class="flex items-start gap-3 text-sm"><Icono nombre="lugar" class="mt-0.5 shrink-0 text-grava" />{CONTACTO.direccion}</p>
  </aside>
</div>
