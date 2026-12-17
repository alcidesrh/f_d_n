<script lang="ts">
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { inicio } from '#lib/dominio/apps.ts'
  import { destinoSeguro, REDIRECT_QUERY } from '#lib/dominio/redirect.ts'
  import { fechaDeHoy, partesHora } from '#lib/dominio/tiempo/guatemala.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { onMount } from 'svelte'

  const EMPRESAS = ['La Pionera', 'Rosita', 'Maya de Oro', 'Starbus', 'Corporación La Pionera']

  let usuario = $state('')
  let clave = $state('')
  let error = $state<string | null>(null)
  let entrando = $state(false)
  let ahora = $state(new Date())
  const reloj = $derived(partesHora(ahora))

  onMount(() => {
    const t = setInterval(() => (ahora = new Date()), 15_000)
    return () => clearInterval(t)
  })

  async function entrar(e: SubmitEvent) {
    e.preventDefault()
    if (!usuario.trim() || !clave) {
      error = 'Escribe tu usuario y tu contraseña.'
      return
    }
    error = null
    entrando = true
    try {
      await sesion.login(usuario.trim(), clave)
      await goto(destinoSeguro(page.url.searchParams.get(REDIRECT_QUERY)) ?? inicio(), { replaceState: true })
    } catch (causa) {
      error = causa instanceof HttpError && causa.status === 401 ? 'Usuario o contraseña incorrectos.' : textoDeError(causa)
      entrando = false
    }
  }
</script>

<div class="grid min-h-dvh md:grid-cols-[minmax(0,1.1fr)_minmax(22rem,0.9fr)]">
  <section class="relative flex flex-col justify-between overflow-hidden bg-asfalto px-6 py-6 text-sobre-asfalto md:px-12 md:py-10" aria-label="Fuentes del Norte">
    <p class="text-lg font-semibold tracking-tight">Fuentes del Norte</p>

    <div class="my-10 md:my-0">
      <p class="text-sm text-sobre-asfalto-3">{fechaDeHoy(ahora)}, hora de Guatemala</p>
      <p class="letrero mt-2 flex items-baseline gap-3 text-[clamp(4.5rem,13vw,10rem)] font-semibold text-ambar-asfalto">
        {reloj.hora}<span class="text-[0.28em] font-medium text-sobre-asfalto-2">{reloj.periodo}</span>
      </p>
    </div>

    <!-- La línea de una ruta: cada empresa del grupo es una parada. -->
    <ol class="hidden md:flex items-start" aria-label="Empresas del grupo">
      {#each EMPRESAS as empresa, i}
        <li class="relative flex-1 pt-5 text-xs text-sobre-asfalto-3">
          <span class="absolute top-[5px] left-0 h-0.5 bg-linea-asfalto {i === EMPRESAS.length - 1 ? 'w-2' : 'right-0'}"></span>
          <span class="absolute top-0 left-0 size-3 rounded-full border-2 border-jade-asfalto bg-asfalto"></span>
          <span class="block pr-3">{empresa}</span>
        </li>
      {/each}
    </ol>
  </section>

  <section class="flex items-center justify-center bg-anden px-6 py-10">
    <form class="w-full max-w-sm" onsubmit={entrar} novalidate>
      <h1 class="text-2xl font-semibold">Iniciar sesión</h1>
      <p class="mt-1 text-tinta-2">Con el usuario que te dio tu administrador.</p>

      <div class="mt-8 flex flex-col gap-5">
        <Campo etiqueta="Usuario" para="usuario">
          <input id="usuario" class={control} autocomplete="username" autocapitalize="none" spellcheck="false" bind:value={usuario} aria-invalid={error ? true : undefined} />
        </Campo>
        <Campo etiqueta="Contraseña" para="clave">
          <input id="clave" type="password" class={control} autocomplete="current-password" bind:value={clave} aria-invalid={error ? true : undefined} />
        </Campo>
      </div>

      {#if error}
        <p class="mt-4 rounded-md bg-rojo-suave px-3 py-2 text-sm text-rojo" role="alert">{error}</p>
      {/if}

      <Boton type="submit" variante="principal" tam="lg" class="mt-6 w-full" ocupado={entrando}>Entrar</Boton>
    </form>
  </section>
</div>
