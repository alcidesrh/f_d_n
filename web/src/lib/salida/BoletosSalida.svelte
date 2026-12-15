<script lang="ts">
  /**
   * Los boletos que ocupan asiento en la salida: por estación (facturados,
   * cortesía, voucher), página web y agencias. Cada grupo se despliega; si hay
   * uno solo, empieza abierto. Cada boleto abre su consulta en Boletos.
   */
  import type { BoletoSalida, BoletosSalida } from '#lib/dominio/salida/types.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { fechaMedia } from './formato.ts'

  let { boletos }: { boletos: BoletosSalida } = $props()
  interface Sub { clave: string; titulo: string; color: string; filas: BoletoSalida[] }
  interface Grupo { clave: string; titulo: string; icono: string; total: number; subs: Sub[] }
  const v = $derived(boletos.vigentes)
  const grupos = $derived<Grupo[]>(
    [
      ...v.estaciones.map((e) => {
        const subs = [
          { clave: 'facturados', titulo: 'Facturados', color: 'bg-canal-estacion', filas: e.facturados },
          { clave: 'cortesia', titulo: 'Cortesía', color: 'bg-preventa', filas: e.cortesia },
          { clave: 'voucher', titulo: 'Voucher', color: 'bg-tinta-3', filas: e.voucher },
        ].filter((s) => s.filas.length)
        return { clave: `estacion:${e.estacion}`, titulo: e.estacion, icono: 'location-on-outline', total: subs.reduce((n, s) => n + s.filas.length, 0), subs }
      }),
      { clave: 'web', titulo: 'Página web', icono: 'language', total: v.web.length, subs: [{ clave: 'web', titulo: '', color: 'bg-canal-web', filas: v.web }] },
      { clave: 'agencias', titulo: 'Agencias', icono: 'storefront-outline', total: v.agencias.length, subs: [{ clave: 'agencias', titulo: '', color: 'bg-canal-agencia', filas: v.agencias }] },
    ].filter((g) => g.total > 0),
  )
  const consultar = (id: number) => enlace('boletos', {}, { id: String(id) })
</script>

{#if !grupos.length}
  <p class="py-2 text-sm text-tinta-3">La salida no tiene asientos ocupados.</p>
{:else}
  <div class="flex flex-col divide-y divide-linea rounded-md border border-linea">
    {#each grupos as g (g.clave)}
      <details open={grupos.length === 1} class="group">
        <summary class="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm hover:bg-realce/60 [&::-webkit-details-marker]:hidden">
          <Icono nombre="chevron-right" tam={18} class="text-tinta-3 transition-transform group-open:rotate-90" />
          <Icono nombre={g.icono} tam={17} class="text-tinta-3" />
          <span class="flex-1 font-medium">{g.titulo}</span>
          <span class="tabular-nums text-tinta-2">{g.total}</span>
        </summary>
        <div class="flex flex-col gap-2 px-3 pb-3">
          {#each g.subs as s (s.clave)}
            {#if s.titulo}<p class="mt-1 flex items-center gap-1.5 text-xs font-semibold text-tinta-3"><span class="size-2.5 rounded-sm {s.color}"></span>{s.titulo} <span class="font-normal">{s.filas.length}</span></p>{/if}
            <ul class="flex flex-col">
              {#each s.filas as b (b.id)}
                {@const href = consultar(b.id)}
                <li class="grid grid-cols-[2.5rem_minmax(0,1fr)_auto] items-baseline gap-2 border-b border-dashed border-linea py-1.5 text-sm last:border-b-0">
                  <span class="letrero text-lg leading-none font-bold tabular-nums">{b.asiento}</span>
                  <span class="min-w-0">
                    <span class="block truncate">{b.cliente ?? 'Sin cliente'}</span>
                    <span class="block truncate text-xs text-tinta-3">{[b.usuario, b.agencia, b.creado ? fechaMedia(b.creado) : null].filter(Boolean).join(', ')}</span>
                  </span>
                  {#if href}<a {href} class="text-xs text-jade underline-offset-2 hover:underline">Boleto {b.id}</a>{:else}<span class="text-xs text-tinta-3">Boleto {b.id}</span>{/if}
                </li>
              {/each}
            </ul>
          {/each}
        </div>
      </details>
    {/each}
  </div>
{/if}
