<script lang="ts">
  /**
   * Mi cuenta: lo que cada quien edita de sí mismo, en secciones (perfil,
   * seguridad, notificaciones y apariencia). La abierta va en `?seccion=`. El
   * usuario, los roles y los permisos los administra otra persona.
   */
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import Avatar from '#lib/chat/Avatar.svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { cambiarPassword, cambiarReporte, fetchCuenta, fetchMisReportes, guardarCuenta, quitarFoto, subirFoto, type Cuenta, type DatosCuenta, type MisReportes, type ReporteSuscribible } from '#lib/cuenta/api.ts'
  import { recortarCuadrada } from '#lib/cuenta/foto.ts'
  import { faltaEnClave, SECCIONES, seccionDe, type SeccionId } from '#lib/cuenta/secciones.ts'
  import { apariencia, type Modo } from '#lib/estado/apariencia.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import { esAppNativa } from '#lib/pwa/nativo.ts'
  import { push } from '#lib/pwa/push.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let cuenta = $state.raw<Cuenta | null>(null)
  let error = $state('')
  const activa = $derived(seccionDe(urlActual().searchParams.get('seccion')))
  const seccion = $derived(SECCIONES.find((s) => s.id === activa)!)
  const nombre = $derived(cuenta ? [cuenta.nombre, cuenta.apellido].filter(Boolean).join(' ') || cuenta.username : '')
  const vinculos = $derived(cuenta ? [cuenta.empresa, cuenta.estacion, cuenta.agencia].filter((v): v is string => Boolean(v)) : [])

  async function cargar() {
    error = ''
    try {
      alCambiar(await fetchCuenta())
    } catch (e) {
      error = textoDeError(e) || 'No se pudo cargar su cuenta.'
    }
  }
  onMount(() => void cargar())

  /** Lo guardado se refleja también en el chat (nombre y foto). */
  function alCambiar(c: Cuenta) {
    cuenta = c
    if (chat.yo?.id === c.id) chat.yo = { ...chat.yo, foto: c.foto }
  }

  function elegir(id: SeccionId) {
    const q = new URLSearchParams(urlActual().search)
    q.set('seccion', id)
    void goto(`?${q}`, { replace: true, shallow: true })
  }

  // Perfil
  let datos = $state<Record<keyof DatosCuenta, string>>({ nombre: '', apellido: '', email: '', telefono: '', nit: '', direccion: '' })
  let cargados = $state(0)
  $effect(() => {
    const c = cuenta
    if (!c || cargados === c.id) return
    cargados = c.id
    datos = { nombre: c.nombre, apellido: c.apellido ?? '', email: c.email ?? '', telefono: c.telefono ?? '', nit: c.nit ?? '', direccion: c.direccion ?? '' }
  })
  let guardando = $state(false)
  let subiendo = $state(false)
  let elegirFoto = $state<HTMLInputElement | null>(null)

  async function guardarDatos(e: SubmitEvent) {
    e.preventDefault()
    if (!datos.nombre.trim() || guardando) return
    guardando = true
    try {
      const nulo = (v: string) => v.trim() || null
      alCambiar(await guardarCuenta({ nombre: datos.nombre.trim(), apellido: nulo(datos.apellido), email: nulo(datos.email), telefono: nulo(datos.telefono), nit: nulo(datos.nit), direccion: nulo(datos.direccion) }))
      avisos.exito('Datos guardados')
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudieron guardar los datos.')
    } finally {
      guardando = false
    }
  }

  async function alElegirFoto(e: Event & { currentTarget: HTMLInputElement }) {
    const archivo = e.currentTarget.files?.[0]
    e.currentTarget.value = ''
    if (!archivo) return
    subiendo = true
    try {
      alCambiar(await subirFoto(await recortarCuadrada(archivo)))
      avisos.exito('Foto actualizada')
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo cambiar la foto.')
    } finally {
      subiendo = false
    }
  }

  async function quitarLaFoto() {
    subiendo = true
    try {
      alCambiar(await quitarFoto())
      avisos.exito('Foto quitada')
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo quitar la foto.')
    } finally {
      subiendo = false
    }
  }

  // Seguridad
  let clave = $state({ actual: '', nueva: '', repetida: '' })
  let verClave = $state(false)
  let intentoClave = $state(false)
  let cambiando = $state(false)
  const faltaClave = $derived(faltaEnClave(clave.actual, clave.nueva, clave.repetida))

  async function cambiarClave(e: SubmitEvent) {
    e.preventDefault()
    intentoClave = true
    if (faltaClave || cambiando) return
    cambiando = true
    try {
      await cambiarPassword(clave.actual, clave.nueva)
      clave = { actual: '', nueva: '', repetida: '' }
      intentoClave = false
      avisos.exito('Contraseña cambiada')
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo cambiar la contraseña.')
    } finally {
      cambiando = false
    }
  }

  // Notificaciones
  let reportes = $state.raw<MisReportes | null>(null)
  let errorReportes = $state('')
  let cambiandoReporte = $state<string | null>(null)
  $effect(() => {
    if (activa === 'notificaciones' && !reportes) void cargarReportes()
  })
  $effect(() => {
    if (activa === 'notificaciones') void push.revisar().catch(() => undefined)
  })

  // Los mensajes del chat con la app cerrada, en este equipo.
  let cambiandoPush = $state(false)
  async function alternarPush(activar: boolean) {
    cambiandoPush = true
    try {
      if (!activar) await push.desactivar()
      else if ((await push.activar()) === 'activas') avisos.exito('Notificaciones activadas en este dispositivo.')
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudieron cambiar las notificaciones.')
    } finally {
      cambiandoPush = false
    }
  }
  const textoPush = $derived(
    push.estado === 'bloqueadas'
      ? esAppNativa()
        ? 'Están bloqueadas para esta app: permítalas en los ajustes del teléfono.'
        : 'El navegador las tiene bloqueadas para este sitio: permítalas en su configuración.'
      : 'Avisa quién escribe y el inicio del mensaje aunque la app esté cerrada. Se desactivan al cerrar sesión.',
  )
  async function cargarReportes() {
    errorReportes = ''
    try {
      reportes = await fetchMisReportes()
    } catch (err) {
      errorReportes = textoDeError(err) || 'No se pudieron cargar los reportes.'
    }
  }
  async function cambiar(r: ReporteSuscribible, porChat: boolean, porCorreo: boolean) {
    cambiandoReporte = r.codigo
    try {
      reportes = await cambiarReporte(r.codigo, porChat, porCorreo)
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo cambiar el reporte.')
    } finally {
      cambiandoReporte = null
    }
  }
  const visibles = $derived(reportes?.reportes.filter((r) => r.puede || r.suscrito) ?? [])

  const MODOS: { valor: Modo; texto: string; icono: string }[] = [
    { valor: 'claro', texto: 'Claro', icono: 'light-mode-outline' },
    { valor: 'oscuro', texto: 'Oscuro', icono: 'dark-mode-outline' },
    { valor: 'sistema', texto: 'Como el equipo', icono: 'contrast' },
  ]
</script>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !cuenta}
    <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else}
    <div class="grid grid-cols-1 items-start gap-5 @4xl:grid-cols-[15rem_minmax(0,1fr)] @4xl:gap-8">
      <aside class="flex min-w-0 flex-col gap-4 @4xl:sticky @4xl:top-20">
        <div class="flex items-center gap-3">
          <Avatar id={cuenta.id} nombre={nombre} foto={cuenta.foto} tam="lg" />
          <div class="min-w-0">
            <p class="truncate font-semibold">{nombre}</p>
            <p class="truncate text-sm text-tinta-3">{cuenta.username}</p>
            {#each vinculos as v (v)}<p class="truncate text-xs text-tinta-3">{v}</p>{/each}
          </div>
        </div>
        <nav aria-label="Secciones de Mi cuenta" class="-mx-4 overflow-x-auto px-4 @4xl:mx-0 @4xl:overflow-visible @4xl:px-0">
          <ul class="flex gap-1 @4xl:flex-col">
            {#each SECCIONES as s (s.id)}
              <li class="shrink-0">
                <button
                  type="button"
                  class="flex h-10 w-full items-center gap-2.5 rounded-md px-3 text-sm whitespace-nowrap {activa === s.id ? 'bg-jade-suave font-medium text-tinta' : 'text-tinta-2 hover:bg-realce'}"
                  aria-current={activa === s.id ? 'page' : undefined}
                  onclick={() => elegir(s.id)}>
                  <Icono nombre={s.icono} tam={19} />{s.titulo}
                </button>
              </li>
            {/each}
          </ul>
        </nav>
      </aside>

      <section class="@container/seccion min-w-0" aria-labelledby="seccion-titulo">
        <header class="mb-5 border-b border-linea pb-3">
          <h2 id="seccion-titulo" class="text-lg font-semibold">{seccion.titulo}</h2>
          <p class="text-sm text-tinta-2">{seccion.descripcion}</p>
        </header>

        {#if activa === 'perfil'}
          <div class="flex flex-col gap-8">
            <div class="flex flex-wrap items-center gap-5">
              <Avatar id={cuenta.id} nombre={nombre} foto={cuenta.foto} tam="xl" />
              <div class="flex flex-col gap-2">
                <div class="flex flex-wrap gap-2">
                  <Boton tam="sm" icono="photo-camera-outline" ocupado={subiendo} onclick={() => elegirFoto?.click()}>Cambiar foto</Boton>
                  {#if cuenta.foto}<Boton tam="sm" variante="quieto" disabled={subiendo} onclick={quitarLaFoto}>Quitar</Boton>{/if}
                </div>
                <p class="text-xs text-tinta-3">JPG, PNG o WebP. Se recorta en cuadrado y es la que ven en el chat.</p>
              </div>
              <input bind:this={elegirFoto} type="file" accept="image/jpeg,image/png,image/webp" class="hidden" onchange={alElegirFoto} />
            </div>

            <form class="flex flex-col gap-4" onsubmit={guardarDatos}>
              <div class="grid grid-cols-1 gap-4 @xl/seccion:grid-cols-2">
                <Campo etiqueta="Nombre" para="cuenta-nombre" error={!datos.nombre.trim() ? 'El nombre es obligatorio.' : undefined}>
                  <input id="cuenta-nombre" class={control} maxlength="255" autocomplete="given-name" bind:value={datos.nombre} />
                </Campo>
                <Campo etiqueta="Apellido" para="cuenta-apellido"><input id="cuenta-apellido" class={control} maxlength="50" autocomplete="family-name" bind:value={datos.apellido} /></Campo>
                <Campo etiqueta="Correo" para="cuenta-correo" ayuda="Para recibir reportes por correo."><input id="cuenta-correo" type="email" class={control} maxlength="50" autocomplete="email" bind:value={datos.email} /></Campo>
                <Campo etiqueta="Teléfono" para="cuenta-telefono"><input id="cuenta-telefono" type="tel" class={control} maxlength="15" autocomplete="tel" bind:value={datos.telefono} /></Campo>
                <Campo etiqueta="NIT" para="cuenta-nit"><input id="cuenta-nit" class={control} maxlength="20" bind:value={datos.nit} /></Campo>
                <Campo etiqueta="Dirección" para="cuenta-direccion"><input id="cuenta-direccion" class={control} maxlength="255" autocomplete="street-address" bind:value={datos.direccion} /></Campo>
              </div>
              <div class="flex justify-end"><Boton type="submit" variante="principal" ocupado={guardando} disabled={!datos.nombre.trim()}>Guardar cambios</Boton></div>
            </form>
          </div>
        {:else if activa === 'seguridad'}
          <form class="flex max-w-md flex-col gap-4" onsubmit={cambiarClave}>
            <input type="text" class="hidden" autocomplete="username" value={cuenta.username} readonly />
            <Campo etiqueta="Contraseña actual" para="clave-actual">
              <input id="clave-actual" type={verClave ? 'text' : 'password'} class={control} autocomplete="current-password" bind:value={clave.actual} />
            </Campo>
            <Campo etiqueta="Contraseña nueva" para="clave-nueva">
              <input id="clave-nueva" type={verClave ? 'text' : 'password'} class={control} autocomplete="new-password" bind:value={clave.nueva} />
            </Campo>
            <Campo etiqueta="Repita la contraseña nueva" para="clave-repetida">
              <input id="clave-repetida" type={verClave ? 'text' : 'password'} class={control} autocomplete="new-password" bind:value={clave.repetida} />
            </Campo>
            <label class="inline-flex items-center gap-2 text-sm text-tinta-2"><input type="checkbox" class="size-4 accent-jade" bind:checked={verClave} />Mostrar lo que escribo</label>
            {#if intentoClave && faltaClave}<p class="text-sm text-rojo" role="alert">{faltaClave}</p>{/if}
            <div class="flex justify-end"><Boton type="submit" variante="principal" ocupado={cambiando}>Cambiar contraseña</Boton></div>
          </form>
        {:else if activa === 'notificaciones'}
          <div class="mb-6 border-b border-linea pb-6">
            {#if push.estado === 'no-disponible'}
              <p class="text-sm text-tinta-3">Este navegador no puede mostrar los mensajes del chat con la app cerrada.</p>
            {:else}
              <Interruptor activo={push.estado === 'activas'} deshabilitado={push.estado === 'bloqueadas' || cambiandoPush} oncambio={alternarPush}>
                <span class="font-medium">Mensajes del chat en este dispositivo</span>
              </Interruptor>
              <p class="mt-1 max-w-prose pl-11 text-sm {push.estado === 'bloqueadas' ? 'text-ambar' : 'text-tinta-2'}">{textoPush}</p>
            {/if}
          </div>
          <h3 class="mb-3 font-medium">Reportes programados</h3>
          {#if errorReportes}
            <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorReportes}</p>
          {:else if !reportes}
            <div class="h-40 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
          {:else if !visibles.length}
            <p class="text-sm text-tinta-3">Su rol no recibe reportes programados.</p>
          {:else}
            <p class="mb-4 max-w-prose text-sm text-tinta-2">Llegan a los avisos del sistema en el chat o a su correo, con lo que su rol le deja ver.</p>
            <ul class="flex flex-col divide-y divide-linea">
              {#each visibles as r (r.codigo)}
                <li class="flex flex-col gap-2 py-3 @xl/seccion:flex-row @xl/seccion:items-start @xl/seccion:justify-between @xl/seccion:gap-6">
                  <div class="min-w-0">
                    <p class="font-medium">{r.nombre} <span class="text-xs font-normal text-tinta-3">{r.diario ? 'cada mañana' : 'al ocurrir'}</span></p>
                    <p class="text-sm text-tinta-2">{r.puede ? r.descripcion : r.motivo}</p>
                  </div>
                  <div class="flex shrink-0 gap-5">
                    <label class="inline-flex items-center gap-2 text-sm">
                      <input type="checkbox" class="size-4 accent-jade" checked={r.porChat} disabled={(!r.puede && !r.porChat) || cambiandoReporte === r.codigo} onchange={(e) => cambiar(r, e.currentTarget.checked, r.porCorreo)} />Chat
                    </label>
                    <label class="inline-flex items-center gap-2 text-sm" title={reportes.correo ? undefined : 'Agregue su correo en el perfil'}>
                      <input type="checkbox" class="size-4 accent-jade" checked={r.porCorreo} disabled={((!r.puede || !reportes.correo) && !r.porCorreo) || cambiandoReporte === r.codigo} onchange={(e) => cambiar(r, r.porChat, e.currentTarget.checked)} />Correo
                    </label>
                  </div>
                </li>
              {/each}
            </ul>
          {/if}
        {:else}
          <div class="grid max-w-md grid-cols-3 gap-2" role="radiogroup" aria-label="Modo">
            {#each MODOS as m (m.valor)}
              <button
                type="button"
                role="radio"
                aria-checked={apariencia.modo === m.valor}
                class="flex flex-col items-center gap-2 rounded-lg border py-4 text-sm {apariencia.modo === m.valor ? 'border-jade bg-jade-suave text-tinta' : 'border-linea text-tinta-2 hover:bg-realce'}"
                onclick={() => apariencia.cambiar(m.valor)}>
                <Icono nombre={m.icono} tam={24} />{m.texto}
              </button>
            {/each}
          </div>
        {/if}
      </section>
    </div>
  {/if}
</div>
