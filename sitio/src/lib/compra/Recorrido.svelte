<script lang="ts">
  /**
   * El recorrido del bus de arriba abajo: todas sus paradas con su hora
   * («aprox.» si es estimada, «+1» si cae otro día). El tramo del cliente,
   * entre donde sube y donde baja, va marcado; lo de fuera, tenue.
   */
  import { horaDeParada, nombreCorto, papel } from '#lib/dominio/recorrido.ts'
  import type { Salida } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'

  let { s }: { s: Salida } = $props()
  const lengua = usarIdioma()

  const paradas = $derived(s.recorrido ?? [])
  const ultima = $derived(paradas.length - 1)
  const sube = $derived(s.sube ?? 0)
  const baja = $derived(s.baja ?? ultima)
  const filas = $derived(
    paradas.map((p, i) => ({
      p,
      papel: papel(i, sube, baja, ultima),
      dentro: i >= sube && i <= baja,
      hora: horaDeParada(p, paradas[sube]?.hora ?? null, lengua.region),
    })),
  )
</script>

{#if paradas.length > 1}
  <div>
    <h4 class="mb-3 text-sm font-semibold text-grava">{lengua.t('salidas.recorrido')}</h4>
    <ol class="relative">
      {#each filas as f, i (f.p.id)}
        {@const enTramo = i >= sube && i < baja}
        <li class="relative grid grid-cols-[4.5rem_1.25rem_1fr] items-start gap-x-2 pb-3 last:pb-0 {f.dentro ? '' : 'opacity-45'}">
          <span class="hora pt-px text-right text-sm {f.papel === 'cliente' ? 'text-flota' : 'text-grava'}">
            {#if f.hora}
              {f.hora.aprox ? '≈' : ''}{f.hora.hora}<span class="ml-0.5 text-xs">{f.hora.periodo}</span>
              {#if f.hora.dias > 0}<sup class="ml-0.5 text-[0.65rem] text-naranja-2">+{f.hora.dias}</sup>{/if}
            {:else}—{/if}
          </span>
          <span class="relative flex justify-center self-stretch">
            {#if i < ultima}
              <span class="absolute top-2.5 -bottom-0.5 w-0.5 {enTramo ? 'bg-flota' : 'bg-linea-2'}"></span>
            {/if}
            <span
              class="relative mt-1 rounded-full {f.papel === 'cliente'
                ? 'size-3.5 border-[3px] border-flota bg-papel'
                : f.dentro
                  ? 'size-2.5 bg-flota'
                  : 'size-2.5 border-2 border-linea-2 bg-papel'}"
            ></span>
          </span>
          <span class="text-sm leading-snug {f.papel === 'cliente' ? 'font-semibold text-tinta' : ''}">
            {nombreCorto(f.p.nombre)}
            {#if i === sube}<span class="ml-1 rounded bg-flota-suave px-1.5 py-px text-xs font-medium text-flota">{lengua.t('salidas.sube')}</span>{/if}
            {#if i === baja}<span class="ml-1 rounded bg-flota-suave px-1.5 py-px text-xs font-medium text-flota">{lengua.t('salidas.baja')}</span>{/if}
          </span>
        </li>
      {/each}
    </ol>
  </div>
{/if}
