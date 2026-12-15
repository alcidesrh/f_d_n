<script lang="ts">
  /**
   * Correo (MailPace): enviar por MailPace o por el servidor de respaldo, el
   * token de cada dominio verificado, el dominio de las direcciones y el de
   * entrada, la clave del webhook y las direcciones del sistema. Los tokens
   * nunca llegan al navegador: vacío, se conserva el guardado.
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fetchConfigCorreo, guardarConfigCorreo, probarConfigCorreo } from '#lib/proveedores/api.ts'
  import Marco from '#lib/proveedores/Marco.svelte'
  import type { CambiosCorreo, ConfiguracionCorreo, DominioEnvio } from '#lib/proveedores/tipos.ts'
  import { claveValida, direccionValida, dominioDe, dominioValido } from '#lib/proveedores/validar.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  type Direccion = 'remitenteBoletos' | 'remitenteReportes' | 'buzonContacto'
  interface FilaDominio {
    dominio: string
    token: string
    /** Lo guardado para ese dominio (null: nada, o una fila nueva). */
    guardado: DominioEnvio['token']
  }
  const DIRECCIONES: { campo: Direccion; nombre: string; ayuda: string }[] = [
    { campo: 'remitenteBoletos', nombre: 'Remitente de los boletos', ayuda: 'También el del contacto de la página.' },
    { campo: 'remitenteReportes', nombre: 'Remitente de los reportes', ayuda: 'Reportes y avisos programados.' },
    { campo: 'buzonContacto', nombre: 'Buzón de contacto', ayuda: 'Recibe el formulario de la página.' },
  ]

  let config = $state.raw<ConfiguracionCorreo | null>(null)
  let error = $state('')
  let guardando = $state(false)
  let f = $state({ activo: false, servidor: '', puerto: 465, dominio: '', dominioEntrada: '', claveWebhook: '', remitenteBoletos: '', remitenteReportes: '', buzonContacto: '' })
  let dominios = $state<FilaDominio[]>([])

  let pruebaDominio = $state('')
  let pruebaPara = $state('')
  let probando = $state(false)
  let pruebaOk = $state('')
  let errorPrueba = $state('')
  let copiado = $state(false)

  const tieneToken = (d: FilaDominio) => d.token !== '' || d.guardado === 'guardado'
  /** Remitentes cuyo dominio quedará sin token al guardar. */
  const sinToken = $derived.by(() => {
    const con = new Set(dominios.filter(tieneToken).map((d) => d.dominio.toLowerCase()))
    return [...new Set([`usuario@${f.dominio}`, f.remitenteBoletos, f.remitenteReportes].map(dominioDe).filter((d) => d && !con.has(d)))]
  })
  const conToken = $derived((config?.dominiosEnvio ?? []).filter((d) => d.token === 'guardado').map((d) => d.dominio))
  const repetidos = $derived.by(() => {
    const vistos = new Set<string>()
    const rep = new Set<string>()
    for (const d of dominios) {
      const n = d.dominio.trim().toLowerCase()
      if (vistos.has(n)) rep.add(n)
      vistos.add(n)
    }
    return rep
  })
  const valido = $derived(
    dominios.every((d) => dominioValido(d.dominio)) &&
      repetidos.size === 0 &&
      dominioValido(f.servidor) &&
      f.puerto >= 1 &&
      f.puerto <= 65535 &&
      dominioValido(f.dominio) &&
      (!f.dominioEntrada || dominioValido(f.dominioEntrada)) &&
      claveValida(f.claveWebhook) &&
      DIRECCIONES.every((c) => direccionValida(f[c.campo])) &&
      (!f.activo || dominios.some(tieneToken)),
  )

  const cambios = (): CambiosCorreo => ({
    activo: f.activo,
    servidor: f.servidor.trim(),
    puerto: f.puerto,
    dominiosEnvio: dominios.map((d) => ({ dominio: d.dominio.trim().toLowerCase(), token: d.token })),
    dominio: f.dominio.trim().toLowerCase(),
    dominioEntrada: f.dominioEntrada.trim().toLowerCase(),
    claveWebhook: f.claveWebhook.trim(),
    remitenteBoletos: f.remitenteBoletos.trim(),
    remitenteReportes: f.remitenteReportes.trim(),
    buzonContacto: f.buzonContacto.trim(),
  })
  const original = (c: ConfiguracionCorreo): CambiosCorreo => ({
    activo: c.activo,
    servidor: c.servidor,
    puerto: c.puerto,
    dominiosEnvio: c.dominiosEnvio.map((d) => ({ dominio: d.dominio, token: '' })),
    dominio: c.dominio,
    dominioEntrada: c.dominioEntrada ?? '',
    claveWebhook: c.claveWebhook ?? '',
    remitenteBoletos: c.remitenteBoletos,
    remitenteReportes: c.remitenteReportes,
    buzonContacto: c.buzonContacto,
  })
  const sucio = $derived(!!config && JSON.stringify(cambios()) !== JSON.stringify(original(config)))

  function aplicar(c: ConfiguracionCorreo) {
    config = c
    const { dominiosEnvio: _, ...resto } = original(c)
    f = resto
    dominios = c.dominiosEnvio.map((d) => ({ dominio: d.dominio, token: '', guardado: d.token }))
    if (!conToken.includes(pruebaDominio)) pruebaDominio = conToken[0] ?? ''
  }

  onMount(async () => {
    try {
      aplicar(await fetchConfigCorreo())
    } catch (e) {
      error = textoDeError(e)
    }
  })

  async function guardar() {
    guardando = true
    error = ''
    try {
      aplicar(await guardarConfigCorreo(cambios()))
      avisos.exito('Configuración del correo guardada')
    } catch (e) {
      error = textoDeError(e)
    } finally {
      guardando = false
    }
  }

  async function probar(e: SubmitEvent) {
    e.preventDefault()
    if (!pruebaDominio || !direccionValida(pruebaPara)) return
    probando = true
    pruebaOk = ''
    errorPrueba = ''
    try {
      await probarConfigCorreo(pruebaDominio, pruebaPara.trim())
      pruebaOk = pruebaPara.trim()
    } catch (err) {
      errorPrueba = textoDeError(err)
    } finally {
      probando = false
    }
  }

  async function copiar() {
    if (!config) return
    try {
      await navigator.clipboard.writeText(config.webhook)
      copiado = true
      setTimeout(() => (copiado = false), 1500)
    } catch {
      avisos.error('No se pudo copiar: selecciónela a mano.')
    }
  }
</script>

<Marco
  listo={!!config}
  {error}
  activo={f.activo}
  oncambiarActivo={(v) => (f.activo = v)}
  real="Todo el correo del sistema sale por MailPace: el de los usuarios, los boletos, los reportes y el contacto de la página."
  simulado="El correo sale por el servidor de respaldo de la instalación (en desarrollo, a ninguna parte)."
  actualizadaEn={config?.actualizadaEn}
  actualizadaPor={config?.actualizadaPor}
  {sucio}
  {valido}
  {guardando}
  onguardar={guardar}>
  {#snippet aviso()}
    {#if f.activo && !dominios.some(tieneToken)}
      <p class="rounded-md bg-ambar-suave p-3 text-sm text-tinta">Para enviar por MailPace hace falta al menos un dominio con su token.</p>
    {:else if f.activo && sinToken.length}
      <p class="rounded-md bg-ambar-suave p-3 text-sm text-tinta">Sin token, no sale el correo de {sinToken.join(', ')}.</p>
    {/if}
  {/snippet}

  <section class="flex flex-col gap-3" aria-labelledby="co-dominios">
    <div>
      <h2 id="co-dominios" class="font-semibold">Dominios de envío</h2>
      <p class="text-sm text-tinta-2">MailPace da un token por dominio verificado. Cada correo sale con el token del dominio de su remitente.</p>
    </div>
    <ul class="flex flex-col gap-3">
      {#each dominios as d, i (i)}
        {@const malo = !!d.dominio && (!dominioValido(d.dominio) || repetidos.has(d.dominio.trim().toLowerCase()))}
        <li class="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2 @lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_auto]">
          <input class={control} bind:value={d.dominio} placeholder="ejemplo.com" disabled={!!d.guardado} aria-label="Dominio" aria-invalid={malo || undefined} />
          <div class="col-span-2 flex flex-col gap-1 @lg:col-span-1">
            <input
              type="password"
              class={control}
              bind:value={d.token}
              placeholder={d.guardado === 'guardado' ? 'Token guardado: sin cambios' : 'Token del dominio'}
              autocomplete="new-password"
              aria-label="Token de {d.dominio || 'el dominio'}"
              aria-invalid={(d.guardado === 'ilegible' && !d.token) || undefined} />
            {#if d.guardado === 'ilegible' && !d.token}<p class="text-sm text-rojo">Se cifró con otra clave del servidor: vuelva a cargarlo.</p>{/if}
          </div>
          <Boton variante="quieto" icono="delete-outline" aria-label="Quitar {d.dominio || 'este dominio'}" class="col-start-2 row-start-1 @lg:col-start-auto @lg:row-start-auto" onclick={() => dominios.splice(i, 1)} />
        </li>
      {/each}
    </ul>
    <div><Boton tam="sm" icono="add" onclick={() => dominios.push({ dominio: '', token: '', guardado: null })}>Agregar dominio</Boton></div>
    <div class="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
      <Campo etiqueta="Servidor SMTP" para="co-servidor">
        <input id="co-servidor" class={control} bind:value={f.servidor} aria-invalid={!dominioValido(f.servidor) || undefined} />
      </Campo>
      <Campo etiqueta="Puerto" para="co-puerto">
        <input id="co-puerto" type="number" min="1" max="65535" class="{control} tabular-nums" bind:value={f.puerto} />
      </Campo>
    </div>
  </section>

  <section class="flex flex-col gap-3" aria-labelledby="co-usuarios">
    <h2 id="co-usuarios" class="font-semibold">Correo de los usuarios</h2>
    <div class="grid grid-cols-1 gap-3 @lg:grid-cols-2">
      <Campo etiqueta="Dominio de las direcciones" para="co-dominio" ayuda="usuario@{f.dominio || '…'}">
        <input id="co-dominio" class={control} bind:value={f.dominio} aria-invalid={!dominioValido(f.dominio) || undefined} />
      </Campo>
      <Campo etiqueta="Dominio de entrada" para="co-entrada" ayuda="MailPace solo recibe en un subdominio: las respuestas vuelven a él.">
        <input id="co-entrada" class={control} bind:value={f.dominioEntrada} placeholder="Vacío: {f.dominio || 'el mismo'}" aria-invalid={(!!f.dominioEntrada && !dominioValido(f.dominioEntrada)) || undefined} />
      </Campo>
    </div>
    <Campo etiqueta="Clave pública del webhook" para="co-clave" error={claveValida(f.claveWebhook) ? null : 'No es una clave válida: cópiela de MailPace tal cual.'} ayuda="En MailPace, en la verificación con clave pública del webhook de entrada. Vacía, no se acepta correo entrante.">
      <input id="co-clave" class="{control} font-mono text-xs" bind:value={f.claveWebhook} autocomplete="off" aria-invalid={!claveValida(f.claveWebhook) || undefined} />
    </Campo>
  </section>

  <section class="flex flex-col gap-3" aria-labelledby="co-direcciones">
    <h2 id="co-direcciones" class="font-semibold">Direcciones del sistema</h2>
    {#each DIRECCIONES as c (c.campo)}
      <Campo etiqueta={c.nombre} para="co-{c.campo}" ayuda={c.ayuda}>
        <input id="co-{c.campo}" type="email" class={control} bind:value={f[c.campo]} aria-invalid={!direccionValida(f[c.campo]) || undefined} />
      </Campo>
    {/each}
  </section>

  {#snippet lado()}
    {#if config}
      <section class="flex flex-col gap-2" aria-labelledby="co-webhook">
        <div class="flex items-center justify-between gap-3">
          <h2 id="co-webhook" class="font-semibold">Webhook de entrada</h2>
          <Pastilla etiqueta={config.claveWebhook ? 'Firma verificada' : 'Sin clave: se rechaza'} severidad={config.claveWebhook ? 'success' : 'warn'} />
        </div>
        <p class="text-sm text-tinta-2">Pegue esta dirección en MailPace para que lo que llega al dominio de entrada aparezca en el correo de cada usuario.</p>
        <div class="flex items-center gap-1 rounded-md border border-linea bg-realce p-1 pl-3">
          <code class="min-w-0 flex-1 truncate font-mono text-xs" title={config.webhook}>{config.webhook}</code>
          <Boton variante="quieto" tam="sm" aria-label="Copiar la dirección" onclick={copiar}><Icono nombre={copiado ? 'check' : 'content-copy-outline'} tam={18} /></Boton>
        </div>
      </section>
    {/if}

    <form class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-4" onsubmit={probar}>
      <div>
        <h2 class="font-semibold">Enviar una prueba</h2>
        <p class="text-sm text-tinta-2">Manda un correo desde no-responder@ del dominio elegido con el token guardado, aunque MailPace esté apagado.</p>
      </div>
      {#if conToken.length}
        <div class="grid grid-cols-1 gap-2 @lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
          <select class={seleccion} bind:value={pruebaDominio} aria-label="Dominio">
            {#each conToken as d (d)}<option value={d}>{d}</option>{/each}
          </select>
          <input type="email" class={control} bind:value={pruebaPara} placeholder="Para (su correo)" aria-label="Para" />
        </div>
        <div><Boton type="submit" tam="sm" icono="send-outline" ocupado={probando} disabled={!pruebaDominio || !direccionValida(pruebaPara)}>Enviar prueba</Boton></div>
      {:else}
        <p class="text-sm text-tinta-3">Guarde primero un dominio con su token.</p>
      {/if}
      {#if pruebaOk}<p class="rounded-md bg-jade-suave p-3 text-sm" role="status">MailPace la aceptó. Revise la bandeja de {pruebaOk}.</p>{/if}
      {#if errorPrueba}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorPrueba}</p>{/if}
    </form>
  {/snippet}
</Marco>
