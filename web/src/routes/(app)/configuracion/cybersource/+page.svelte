<script lang="ts">
  /**
   * Pasarela de pago (Cybersource): la real o la simulada, el ambiente (URL de
   * la API) y el Org ID de la huella del dispositivo. El comercio de cada
   * empresa se carga por consola.
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fetchCybersource, guardarCybersource, URLS_CYBERSOURCE } from '#lib/proveedores/api.ts'
  import Marco from '#lib/proveedores/Marco.svelte'
  import type { ConfiguracionCybersource } from '#lib/proveedores/tipos.ts'
  import { urlValida } from '#lib/proveedores/validar.ts'
  import Campo from '#lib/ui/Campo.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'

  type Ambiente = 'pruebas' | 'produccion' | 'otra'
  const AMBIENTES: { id: Ambiente; nombre: string }[] = [
    { id: 'pruebas', nombre: 'Pruebas' },
    { id: 'produccion', nombre: 'Producción' },
    { id: 'otra', nombre: 'Otra URL' },
  ]
  const ambienteDe = (u: string): Ambiente => (u === URLS_CYBERSOURCE.pruebas ? 'pruebas' : u === URLS_CYBERSOURCE.produccion ? 'produccion' : 'otra')

  let config = $state.raw<ConfiguracionCybersource | null>(null)
  let error = $state('')
  let guardando = $state(false)
  let activo = $state(false)
  let url = $state('')
  let orgId = $state('')
  let ambiente = $state<Ambiente>('pruebas')

  const urlOk = $derived(urlValida(url))
  const sinComercio = $derived((config?.empresas ?? []).filter((e) => !e.comercio).map((e) => e.nombre))
  const sucio = $derived(!!config && (activo !== config.activo || url.trim() !== config.url || orgId.trim() !== (config.orgId ?? '')))

  function aplicar(c: ConfiguracionCybersource) {
    config = c
    activo = c.activo
    url = c.url
    orgId = c.orgId ?? ''
    ambiente = ambienteDe(c.url)
  }

  function elegirAmbiente(id: string) {
    ambiente = id as Ambiente
    if (ambiente !== 'otra') url = URLS_CYBERSOURCE[ambiente]
  }

  onMount(async () => {
    try {
      aplicar(await fetchCybersource())
    } catch (e) {
      error = textoDeError(e)
    }
  })

  async function guardar() {
    guardando = true
    error = ''
    try {
      aplicar(await guardarCybersource({ activo, url: url.trim(), orgId: orgId.trim() }))
      avisos.exito('Configuración de Cybersource guardada')
    } catch (e) {
      error = textoDeError(e)
    } finally {
      guardando = false
    }
  }
</script>

<Marco
  listo={!!config}
  {error}
  {activo}
  oncambiarActivo={(v) => (activo = v)}
  real="Los pagos con tarjeta de la página se cobran en Cybersource."
  simulado="Los pagos con tarjeta de la página van a la pasarela simulada: no se cobra nada."
  actualizadaEn={config?.actualizadaEn}
  actualizadaPor={config?.actualizadaPor}
  {sucio}
  valido={urlOk}
  {guardando}
  onguardar={guardar}>
  {#snippet aviso()}
    {#if activo && sinComercio.length}
      <p class="rounded-md bg-ambar-suave p-3 text-sm text-tinta">Sin comercio cargado, la página no podrá cobrar las salidas de {sinComercio.join(', ')}.</p>
    {/if}
  {/snippet}

  <div class="flex flex-col gap-2">
    <Segmentado etiqueta="Ambiente" opciones={AMBIENTES} valor={ambiente} onelegir={elegirAmbiente} />
    {#if ambiente === 'otra'}
      <input class="{control} font-mono text-sm" bind:value={url} placeholder="https://" inputmode="url" aria-label="URL de la API" aria-invalid={!urlOk || undefined} />
      {#if url && !urlOk}<p class="text-sm text-rojo">Tiene que empezar con https://</p>{/if}
    {:else}
      <p class="font-mono text-sm text-tinta-3">{url}</p>
    {/if}
  </div>

  <Campo etiqueta="Org ID de ThreatMetrix" para="cs-org" ayuda="Con él, la página revisa la huella del dispositivo de quien paga para detectar fraude. Vacío, no se revisa.">
    <input id="cs-org" class="{control} font-mono text-sm" bind:value={orgId} placeholder="Sin huella del dispositivo" autocomplete="off" />
  </Campo>

  {#snippet lado()}
    <section class="flex flex-col gap-2" aria-labelledby="cs-empresas">
      <h2 id="cs-empresas" class="font-semibold">Comercio por empresa</h2>
      <ul class="divide-y divide-linea text-sm">
        {#each config?.empresas ?? [] as e (e.nombre)}
          <li class="flex items-center justify-between gap-3 py-2">
            <span class="min-w-0 truncate">{e.nombre}</span>
            {#if e.comercio}<span class="font-mono text-xs text-tinta-2">{e.comercio}</span>{:else}<Pastilla etiqueta="Sin comercio" severidad="secondary" />{/if}
          </li>
        {/each}
      </ul>
      <p class="text-sm text-tinta-3">Se cargan por consola con <code class="font-mono text-xs">app:pago:credencial</code>; la llave secreta se pide oculta.</p>
    </section>
  {/snippet}
</Marco>
