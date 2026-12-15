<script lang="ts">
  /**
   * Certificador FEL (Forcon): Forcon o el simulado, la URL de la API, el
   * usuario y la clave globales (respaldo de las empresas sin credenciales
   * propias) y los emisores en línea. La clave nunca llega al navegador:
   * vacía, se conserva la guardada. «Probar» consulta un establecimiento con
   * lo guardado.
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fetchForcon, guardarForcon, probarForcon, URL_PRUEBAS_FORCON } from '#lib/proveedores/api.ts'
  import Marco from '#lib/proveedores/Marco.svelte'
  import type { ConfiguracionForcon, DatosEstablecimiento, EmisorEnLinea } from '#lib/proveedores/tipos.ts'
  import { urlValida } from '#lib/proveedores/validar.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let config = $state.raw<ConfiguracionForcon | null>(null)
  let error = $state('')
  let guardando = $state(false)
  let activo = $state(false)
  let url = $state('')
  let usuario = $state('')
  let clave = $state('')
  let emisores = $state<EmisorEnLinea[]>([])

  let pruebaNit = $state('')
  let pruebaEstab = $state(1)
  let probando = $state(false)
  let resultado = $state.raw<DatosEstablecimiento | null>(null)
  let errorPrueba = $state('')

  const urlOk = $derived(urlValida(url))
  const valido = $derived(urlOk && emisores.every((p) => p.empresa && p.emisor && p.empresa !== p.emisor))
  const hayGlobal = $derived(!!config?.usuario && !!config?.conClave)
  const sinCredenciales = $derived((config?.empresas ?? []).filter((e) => e.credencial !== 'propia').map((e) => e.nombre))
  const pares = (l: EmisorEnLinea[]) => JSON.stringify(l.map((p) => [p.empresa, p.emisor]))
  const sucio = $derived(
    !!config && (activo !== config.activo || url.trim() !== config.url || usuario.trim() !== (config.usuario ?? '') || clave !== '' || pares(emisores) !== pares(config.emisoresEnLinea)),
  )

  function aplicar(c: ConfiguracionForcon) {
    config = c
    activo = c.activo
    url = c.url
    usuario = c.usuario ?? ''
    clave = ''
    emisores = c.emisoresEnLinea.map((p) => ({ ...p }))
    pruebaNit ||= c.empresas[0]?.nit ?? ''
  }

  onMount(async () => {
    try {
      aplicar(await fetchForcon())
    } catch (e) {
      error = textoDeError(e)
    }
  })

  async function guardar() {
    guardando = true
    error = ''
    try {
      aplicar(await guardarForcon({ activo, url: url.trim(), usuario: usuario.trim(), clave, emisoresEnLinea: emisores }))
      avisos.exito('Configuración de Forcon guardada')
    } catch (e) {
      error = textoDeError(e)
    } finally {
      guardando = false
    }
  }

  async function probar(e: SubmitEvent) {
    e.preventDefault()
    if (!pruebaNit || !pruebaEstab) return
    probando = true
    resultado = null
    errorPrueba = ''
    try {
      resultado = await probarForcon(pruebaNit, pruebaEstab)
    } catch (err) {
      errorPrueba = textoDeError(err)
    } finally {
      probando = false
    }
  }

  function estado(c: ConfiguracionForcon['empresas'][number]['credencial']) {
    if (c === 'propia') return { etiqueta: 'Propias', severidad: 'success' as const }
    if (c === 'ilegible') return { etiqueta: 'Ilegible', severidad: 'danger' as const }
    return hayGlobal ? { etiqueta: 'Usa la global', severidad: 'info' as const } : { etiqueta: 'Sin credenciales', severidad: 'warn' as const }
  }
</script>

<Marco
  listo={!!config}
  {error}
  {activo}
  oncambiarActivo={(v) => (activo = v)}
  real="Las facturas se certifican en Forcon y tienen valor fiscal."
  simulado="Las facturas las «certifica» el simulado: no tienen valor fiscal."
  actualizadaEn={config?.actualizadaEn}
  actualizadaPor={config?.actualizadaPor}
  {sucio}
  {valido}
  {guardando}
  onguardar={guardar}>
  {#snippet aviso()}
    {#if activo && sinCredenciales.length && !hayGlobal}
      <p class="rounded-md bg-ambar-suave p-3 text-sm text-tinta">Sin credenciales propias ni usuario global, no se podrá facturar en {sinCredenciales.join(', ')}.</p>
    {/if}
  {/snippet}

  <Campo etiqueta="URL de la API" para="fel-url" error={url && !urlOk ? 'Tiene que empezar con https://' : null}>
    <input id="fel-url" class="{control} font-mono text-sm" bind:value={url} placeholder="https://" inputmode="url" aria-invalid={!urlOk || undefined} />
    <p class="text-sm text-tinta-3">
      La de pruebas es <button type="button" class="font-mono text-jade underline-offset-2 hover:underline" onclick={() => (url = URL_PRUEBAS_FORCON)}>{URL_PRUEBAS_FORCON}</button>. La de producción la entrega el soporte de Forcon.
    </p>
  </Campo>

  <section class="flex flex-col gap-3" aria-labelledby="fel-global">
    <div>
      <h2 id="fel-global" class="font-semibold">Usuario global</h2>
      <p class="text-sm text-tinta-2">Solo para las empresas sin credenciales propias. Déjelo vacío si cada empresa tiene las suyas.</p>
    </div>
    <div class="grid grid-cols-1 gap-3 @lg:grid-cols-2">
      <Campo etiqueta="Usuario" para="fel-usuario">
        <input id="fel-usuario" class={control} bind:value={usuario} autocomplete="off" />
      </Campo>
      <Campo etiqueta="Clave" para="fel-clave" ayuda={config?.conClave && usuario ? 'Hay una guardada; escriba otra solo para cambiarla.' : undefined}>
        <input id="fel-clave" type="password" class={control} bind:value={clave} disabled={!usuario.trim()} placeholder={config?.conClave && usuario ? 'Sin cambios' : ''} autocomplete="new-password" />
      </Campo>
    </div>
  </section>

  <section class="flex flex-col gap-3" aria-labelledby="fel-emisores">
    <div>
      <h2 id="fel-emisores" class="font-semibold">Emisores en línea</h2>
      <p class="text-sm text-tinta-2">Las compras en la página de una empresa se facturan a nombre de otra, como en el sistema anterior. Vacíe la lista cuando cada empresa tenga su cuenta.</p>
    </div>
    {#if emisores.length}
      <ul class="flex flex-col gap-2">
        {#each emisores as par, i (i)}
          <li class="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)_auto] items-center gap-2">
            <select class={seleccion} bind:value={par.empresa} aria-label="Empresa que vende" aria-invalid={(!!par.empresa && par.empresa === par.emisor) || undefined}>
              <option value="" disabled>Vende…</option>
              {#each config?.empresas ?? [] as e (e.nit)}<option value={e.nit}>{e.nombre}</option>{/each}
            </select>
            <Icono nombre="arrow-forward" tam={18} class="text-tinta-3" />
            <select class={seleccion} bind:value={par.emisor} aria-label="Empresa que factura" aria-invalid={(!!par.emisor && par.empresa === par.emisor) || undefined}>
              <option value="" disabled>Factura…</option>
              {#each config?.empresas ?? [] as e (e.nit)}<option value={e.nit}>{e.nombre}</option>{/each}
            </select>
            <Boton variante="quieto" icono="delete-outline" aria-label="Quitar este par" onclick={() => emisores.splice(i, 1)} />
          </li>
        {/each}
      </ul>
    {/if}
    <div><Boton tam="sm" icono="add" onclick={() => emisores.push({ empresa: '', emisor: '' })}>Agregar un par</Boton></div>
  </section>

  {#snippet lado()}
    <form class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-4" onsubmit={probar}>
      <div>
        <h2 class="font-semibold">Probar la conexión</h2>
        <p class="text-sm text-tinta-2">Consulta un establecimiento en Forcon con la URL y las credenciales guardadas, aunque esté apagado.</p>
      </div>
      <div class="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
        <select class={seleccion} bind:value={pruebaNit} aria-label="Empresa">
          {#each config?.empresas ?? [] as e (e.nit)}<option value={e.nit}>{e.nombre}</option>{/each}
        </select>
        <input type="number" min="1" class={control} bind:value={pruebaEstab} aria-label="Número de establecimiento" />
      </div>
      <div><Boton type="submit" tam="sm" icono="network-check" ocupado={probando} disabled={!pruebaNit || !pruebaEstab}>Probar</Boton></div>
      {#if resultado}
        <div class="rounded-md bg-jade-suave p-3 text-sm" role="status">
          <p class="font-medium">{resultado.razonSocial ?? resultado.nombreComercial}</p>
          <p class="text-tinta-2">{resultado.nombreComercial}, {resultado.direccion}, {resultado.municipio}, {resultado.departamento}</p>
        </div>
      {/if}
      {#if errorPrueba}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorPrueba}</p>{/if}
    </form>

    <section class="flex flex-col gap-2" aria-labelledby="fel-empresas">
      <h2 id="fel-empresas" class="font-semibold">Credenciales por empresa</h2>
      <ul class="divide-y divide-linea text-sm">
        {#each config?.empresas ?? [] as e (e.nit)}
          {@const s = estado(e.credencial)}
          <li class="flex items-center justify-between gap-3 py-2">
            <span class="min-w-0 truncate">{e.nombre} <span class="text-tinta-3 tabular-nums">{e.nit}</span></span>
            <Pastilla etiqueta={s.etiqueta} severidad={s.severidad} />
          </li>
        {/each}
      </ul>
      <p class="text-sm text-tinta-3">Se cargan por consola con <code class="font-mono text-xs">app:fel:credencial</code>. «Ilegible» quiere decir que se cifró con otra clave del servidor y hay que volver a cargarla.</p>
    </section>
  {/snippet}
</Marco>
