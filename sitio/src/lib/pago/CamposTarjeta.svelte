<script lang="ts">
  /**
   * La tarjeta y la dirección registrada en el banco (3-D Secure la pide),
   * para los pagos fuera de la compra: modificar un viaje y el enlace de cobro.
   * Valida en el navegador; la página pide `datos()` cuando `validar()` pasa.
   * La tarjeta solo vive en esta pantalla: `limpiar()` la borra al terminar.
   */
  import * as api from '#lib/dominio/api.ts'
  import { exigeCodigoPostal, expiraValida, luhn, marca, paises, regionParaBanco } from '#lib/dominio/modelo.ts'
  import type { DatosFacturacion, DatosTarjeta, Region } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'

  let { intentado, prefijo = 't' }: { intentado: boolean; prefijo?: string } = $props()
  const lengua = usarIdioma()

  let f = $state({
    pais: 'GT',
    regionId: '' as number | '',
    region: '',
    ciudad: '',
    direccion: '',
    codigoPostal: '',
    titular: '',
    numero: '',
    expira: '',
    cvv: '',
  })
  const listaPaises = $derived(paises(lengua.idioma))
  const usaCodigoPostal = $derived(exigeCodigoPostal(f.pais))
  const tipoTarjeta = $derived(marca(f.numero.replace(/\D/g, '')))

  let regiones = $state<Region[]>([])
  let ciudades = $state<string[]>([])
  let pedidoRegiones = 0
  let pedidoCiudades = 0
  $effect(() => {
    const pais = f.pais
    const pedido = ++pedidoRegiones
    regiones = []
    ciudades = []
    f.regionId = ''
    f.region = ''
    f.ciudad = ''
    if (pais) void api.regiones(pais).catch(() => []).then((l) => pedido === pedidoRegiones && (regiones = l))
  })
  $effect(() => {
    const id = f.regionId
    const pedido = ++pedidoCiudades
    ciudades = []
    f.ciudad = ''
    if (typeof id === 'number') void api.ciudades(id).catch(() => []).then((l) => pedido === pedidoCiudades && (ciudades = l))
  })

  function formatearNumero(e: Event & { currentTarget: HTMLInputElement }) {
    f.numero = e.currentTarget.value.replace(/\D/g, '').slice(0, 19).replace(/(\d{4})(?=\d)/g, '$1 ')
  }
  function formatearVence(e: Event & { currentTarget: HTMLInputElement }) {
    const d = e.currentTarget.value.replace(/\D/g, '').slice(0, 4)
    f.expira = d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d
  }

  const fallas = $derived.by(() => {
    const r: Partial<Record<keyof typeof f, string>> = {}
    const req = lengua.t('pago.requerido')
    if (regiones.length) {
      if (f.regionId === '') r.regionId = req
    } else if (usaCodigoPostal && !/^[A-Za-z]{2}$/.test(f.region.trim())) r.region = lengua.t('pago.regionInvalida')
    if (!f.ciudad.trim()) r.ciudad = req
    if (!f.direccion.trim()) r.direccion = req
    if (usaCodigoPostal && !f.codigoPostal.trim()) r.codigoPostal = req
    if (!f.titular.trim()) r.titular = req
    const numero = f.numero.replace(/\D/g, '')
    if (!luhn(numero) || !marca(numero)) r.numero = lengua.t('pago.tarjetaInvalida')
    if (!expiraValida(f.expira)) r.expira = lengua.t('pago.venceInvalida')
    if (!/^\d{3,4}$/.test(f.cvv.trim())) r.cvv = lengua.t('pago.cvvInvalido')
    return r
  })
  const falla = (campo: keyof typeof f) => (intentado ? fallas[campo] : undefined)

  export function validar(): boolean {
    return Object.keys(fallas).length === 0
  }

  export function datos(): { tarjeta: DatosTarjeta; facturacion: DatosFacturacion } {
    const region = regiones.find((r) => r.id === f.regionId)
    return {
      tarjeta: { numero: f.numero.replace(/\D/g, ''), expira: f.expira, cvv: f.cvv.trim(), titular: f.titular.trim() },
      facturacion: {
        pais: f.pais,
        region: region ? regionParaBanco(f.pais, region) : f.region.trim() || undefined,
        ciudad: f.ciudad.trim(),
        direccion: f.direccion.trim(),
        codigoPostal: usaCodigoPostal && f.codigoPostal ? f.codigoPostal.trim() : undefined,
      },
    }
  }

  export function limpiar() {
    f.numero = f.expira = f.cvv = ''
  }
</script>

<div class="flex flex-col gap-8">
  <div>
    <p class="mb-5 text-sm text-grava">{lengua.t('pago.tarjetaAyuda')}</p>
    <div class="grid grid-cols-2 gap-x-5 gap-y-5">
      <div class="campo col-span-2">
        <label class="etiqueta" for="{prefijo}-numero">{lengua.t('pago.numero')}</label>
        <div class="relative">
          <input id="{prefijo}-numero" class="caja cifras pr-24" autocomplete="cc-number" inputmode="numeric" value={f.numero} oninput={formatearNumero} aria-invalid={!!falla('numero')} />
          {#if tipoTarjeta}<span class="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-flota">{tipoTarjeta === 'visa' ? 'VISA' : 'Mastercard'}</span>{/if}
        </div>
        {#if falla('numero')}<p class="falla">{falla('numero')}</p>{/if}
      </div>
      <div class="campo col-span-2 md:col-span-1">
        <label class="etiqueta" for="{prefijo}-titular">{lengua.t('pago.titular')}</label>
        <input id="{prefijo}-titular" class="caja" autocomplete="cc-name" bind:value={f.titular} aria-invalid={!!falla('titular')} />
        {#if falla('titular')}<p class="falla">{falla('titular')}</p>{/if}
      </div>
      <div class="campo">
        <label class="etiqueta" for="{prefijo}-expira">{lengua.t('pago.vence')}</label>
        <input id="{prefijo}-expira" class="caja cifras" placeholder="MM/AA" autocomplete="cc-exp" inputmode="numeric" value={f.expira} oninput={formatearVence} aria-invalid={!!falla('expira')} />
        {#if falla('expira')}<p class="falla">{falla('expira')}</p>{/if}
      </div>
      <div class="campo md:col-start-2">
        <label class="etiqueta" for="{prefijo}-cvv">{lengua.t('pago.cvv')}</label>
        <input id="{prefijo}-cvv" class="caja cifras md:max-w-40" autocomplete="cc-csc" inputmode="numeric" maxlength="4" bind:value={f.cvv} aria-invalid={!!falla('cvv')} />
        {#if falla('cvv')}<p class="falla">{falla('cvv')}</p>{/if}
      </div>
    </div>
  </div>

  <div>
    <h3 class="text-base font-semibold">{lengua.t('pago.direccion')}</h3>
    <p class="mb-5 text-sm text-grava">{lengua.t('pago.direccionAyuda')}</p>
    <div class="grid gap-x-5 gap-y-5 md:grid-cols-2">
      <div class="campo">
        <label class="etiqueta" for="{prefijo}-pais">{lengua.t('pago.pais')}</label>
        <select id="{prefijo}-pais" class="caja" autocomplete="country" bind:value={f.pais}>
          {#each listaPaises as p (p.value)}<option value={p.value}>{p.label}</option>{/each}
        </select>
      </div>
      {#if regiones.length}
        <div class="campo">
          <label class="etiqueta" for="{prefijo}-regionId">{lengua.t('pago.region')}</label>
          <select id="{prefijo}-regionId" class="caja" autocomplete="address-level1" bind:value={f.regionId} aria-invalid={!!falla('regionId')}>
            <option value="" disabled></option>
            {#each regiones as r (r.id)}<option value={r.id}>{r.nombre}</option>{/each}
          </select>
          {#if falla('regionId')}<p class="falla">{falla('regionId')}</p>{/if}
        </div>
      {:else}
        <div class="campo">
          <label class="etiqueta" for="{prefijo}-region">{lengua.t(usaCodigoPostal ? 'pago.regionCodigo' : 'pago.region')}</label>
          <input id="{prefijo}-region" class="caja" autocomplete="address-level1" maxlength="50" bind:value={f.region} aria-invalid={!!falla('region')} />
          {#if falla('region')}<p class="falla">{falla('region')}</p>{/if}
        </div>
      {/if}
      {#if ciudades.length}
        <div class="campo">
          <label class="etiqueta" for="{prefijo}-ciudad">{lengua.t('pago.ciudad')}</label>
          <select id="{prefijo}-ciudad" class="caja" autocomplete="address-level2" bind:value={f.ciudad} aria-invalid={!!falla('ciudad')}>
            <option value="" disabled></option>
            {#each ciudades as c (c)}<option value={c}>{c}</option>{/each}
          </select>
          {#if falla('ciudad')}<p class="falla">{falla('ciudad')}</p>{/if}
        </div>
      {:else}
        <div class="campo">
          <label class="etiqueta" for="{prefijo}-ciudad">{lengua.t('pago.ciudad')}</label>
          <input id="{prefijo}-ciudad" class="caja" autocomplete="address-level2" maxlength="50" bind:value={f.ciudad} aria-invalid={!!falla('ciudad')} />
          {#if falla('ciudad')}<p class="falla">{falla('ciudad')}</p>{/if}
        </div>
      {/if}
      <div class="campo" class:md:col-span-2={!usaCodigoPostal}>
        <label class="etiqueta" for="{prefijo}-direccion">{lengua.t('pago.calle')}</label>
        <input id="{prefijo}-direccion" class="caja" autocomplete="address-line1" maxlength="60" bind:value={f.direccion} aria-invalid={!!falla('direccion')} />
        {#if falla('direccion')}<p class="falla">{falla('direccion')}</p>{/if}
      </div>
      {#if usaCodigoPostal}
        <div class="campo">
          <label class="etiqueta" for="{prefijo}-codigoPostal">{lengua.t('pago.codigoPostal')}</label>
          <input id="{prefijo}-codigoPostal" class="caja" autocomplete="postal-code" maxlength="10" bind:value={f.codigoPostal} aria-invalid={!!falla('codigoPostal')} />
          {#if falla('codigoPostal')}<p class="falla">{falla('codigoPostal')}</p>{/if}
        </div>
      {/if}
    </div>
  </div>
</div>
