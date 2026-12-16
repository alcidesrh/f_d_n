<script lang="ts">
  /**
   * Las rutas de las salidas que ya salieron: ocupación y su cambio en puntos,
   * ingresos e ingreso por salida. Saturada (85% o más) o baja (menos de 35%),
   * con 3 salidas o más. Ordenable; la lista se desplaza con la cabecera fija.
   */
  import { resumenRutas } from '#lib/dominio/tablero/analisis.ts'
  import { dinero, numero, porciento, variacion } from '#lib/dominio/tablero/formato.ts'
  import type { RutaTablero } from '#lib/dominio/tablero/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import BarraOcupacion from './BarraOcupacion.svelte'
  import Variacion from './Variacion.svelte'

  let { rutas }: { rutas: RutaTablero[] } = $props()
  type Campo = 'nombre' | 'salidas' | 'ocupacion' | 'ingresos' | 'ingresoPorSalida'
  let orden = $state<{ campo: Campo; desc: boolean }>({ campo: 'ingresos', desc: true })
  const resumen = $derived(resumenRutas(rutas))
  const ordenadas = $derived(
    [...rutas].sort((a, b) => {
      const x = a[orden.campo] ?? -1
      const y = b[orden.campo] ?? -1
      const c = typeof x === 'string' ? x.localeCompare(String(y), 'es') : (x as number) - (y as number)
      return orden.desc ? -c : c
    }),
  )
  const ordenar = (campo: Campo) => (orden = orden.campo === campo ? { campo, desc: !orden.desc } : { campo, desc: campo !== 'nombre' })
  const COLUMNAS: { campo: Campo; titulo: string; clase: string }[] = [
    { campo: 'nombre', titulo: 'Ruta', clase: 'text-left' },
    { campo: 'salidas', titulo: 'Salidas', clase: 'text-right' },
    { campo: 'ocupacion', titulo: 'Ocupación', clase: 'text-left' },
    { campo: 'ingresos', titulo: 'Ingresos', clase: 'text-right' },
    { campo: 'ingresoPorSalida', titulo: 'Por salida', clase: 'text-right' },
  ]
</script>

<div class="flex flex-col gap-3">
  {#if !rutas.length}
    <p class="py-6 text-center text-sm text-tinta-3">Ninguna salida del periodo ha salido todavía.</p>
  {:else}
    <p class="text-sm text-tinta-2">{resumen.rutas80} de {rutas.length} rutas hacen el 80% de los ingresos{#if resumen.bajas}; las de baja ocupación aportan el {porciento(resumen.ingresoBajas)}{/if}.</p>
    <div class="max-h-80 overflow-auto rounded-md border border-linea">
      <table class="w-full min-w-[34rem] border-collapse text-sm">
        <thead class="sticky top-0 z-[1] bg-papel text-tinta-2">
          <tr class="border-b border-linea">
            {#each COLUMNAS as c (c.campo)}
              <th scope="col" class="px-3 py-2 font-medium {c.clase}" aria-sort={orden.campo === c.campo ? (orden.desc ? 'descending' : 'ascending') : undefined}>
                <button type="button" class="inline-flex items-center gap-1 hover:text-tinta {orden.campo === c.campo ? 'text-tinta' : ''}" onclick={() => ordenar(c.campo)}>
                  {c.titulo}{#if orden.campo === c.campo}<Icono nombre={orden.desc ? 'arrow-downward' : 'arrow-upward'} tam={14} />{/if}
                </button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each ordenadas as r (r.id)}
            <tr class="border-b border-linea last:border-b-0">
              <td class="max-w-56 px-3 py-2">
                <div class="flex items-center gap-2">
                  <span class="truncate font-medium" title={r.nombre}>{r.nombre}</span>
                  {#if r.senal === 'saturada'}<span class="shrink-0 rounded-full bg-jade-suave px-2 text-xs font-semibold text-jade">Saturada</span>
                  {:else if r.senal === 'baja'}<span class="shrink-0 rounded-full bg-ambar-suave px-2 text-xs font-semibold text-ambar">Baja</span>{/if}
                </div>
                <div class="text-xs text-tinta-3">{numero(r.boletos)} boletos</div>
              </td>
              <td class="px-3 py-2 text-right tabular-nums">{numero(r.salidas)}</td>
              <td class="w-44 px-3 py-2">
                <div class="flex items-center gap-2"><BarraOcupacion valor={r.ocupacion} class="flex-1" /><Variacion v={variacion(r.ocupacion, r.ocupacionAnterior, { puntos: true })} class="text-xs" /></div>
              </td>
              <td class="px-3 py-2 text-right whitespace-nowrap tabular-nums" title={dinero(r.ingresos)}>{dinero(r.ingresos, true)}</td>
              <td class="px-3 py-2 text-right whitespace-nowrap tabular-nums" title={dinero(r.ingresoPorSalida)}>{dinero(r.ingresoPorSalida, true)}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>
