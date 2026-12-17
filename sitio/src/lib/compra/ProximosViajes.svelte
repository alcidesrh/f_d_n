<script lang="ts">
  /**
   * Los próximos viajes ya comprados en este navegador (si tiene la llave de
   * «Mis compras»). Sin llave o sin viajes, no muestra nada.
   */
  import { onMount } from 'svelte'
  import * as api from '#lib/dominio/api.ts'
  import { guardarLlave, leerLlave } from '#lib/dominio/llave.ts'
  import type { ViajeComprado } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import HoraSubida from './HoraSubida.svelte'

  const lengua = usarIdioma()
  let proximos = $state<ViajeComprado[]>([])

  onMount(async () => {
    const llave = leerLlave()
    if (!llave) return
    try {
      const r = await api.misCompras(llave)
      guardarLlave(r.llave)
      proximos = r.futuros
    } catch (e) {
      // Si la llave venció, se quita; si fue la red, simplemente no se muestra.
      if (e instanceof api.ErrorPublico && e.estado === 401) guardarLlave(null)
    }
  })
</script>

{#if proximos.length}
  <section class="flex flex-col gap-3" aria-labelledby="proximos">
    <div class="flex flex-wrap items-baseline justify-between gap-2">
      <h2 id="proximos" class="text-lg font-bold text-flota">{lengua.t('misCompras.futuros')}</h2>
      <a href={lengua.ruta('mis-compras')} class="btn-texto text-sm">{lengua.t('misCompras.titulo')}<Icono nombre="flecha-der" tam={16} /></a>
    </div>
    {#each proximos as v (v.id)}
      <article class="boleto flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div class="min-w-0">
          <p class="font-semibold">{v.origen} – {v.destino}</p>
          <p class="text-sm">{#if v.boletos[0]}<HoraSubida s={v.boletos[0].salida} />{/if}</p>
          <p class="mt-1 text-sm text-grava">
            {lengua.t('compra.asientos')}: <span class="cifras">{v.boletos.map((b) => `${b.asiento}${b.clase === 'B' ? ' B' : ''}`).join(', ')}</span>
          </p>
        </div>
        {#if v.editable}
          <a href={lengua.ruta(`mis-compras/${v.id}/modificar`)} class="btn btn-linea shrink-0"><Icono nombre="editar" tam={18} />{lengua.t('misCompras.modificar')}</a>
        {/if}
      </article>
    {/each}
  </section>
{/if}
