<script lang="ts">
  /**
   * El croquis del bus para elegir asientos: cada planta como la ve quien
   * sube (el chofer adelante), una rejilla con los asientos y las señales
   * (chofer, puerta). Cada asiento es un botón de 44 px con su número; el
   * respaldo grueso arriba lo hace leer como asiento sin dibujos de más.
   */
  import type { AsientoCroquis, ElementoCroquis, EstadoAsiento } from '#lib/dominio/croquis/types.ts'
  import { columnasPasillo, esAsiento, indexar, plantasDe, rejillas } from '#lib/dominio/croquis/model.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    croquis,
    estado,
    alTocar,
    tituloPlanta,
  }: {
    croquis: readonly ElementoCroquis[]
    estado: (a: AsientoCroquis) => EstadoAsiento
    alTocar: (a: AsientoCroquis) => void
    /** Encabezado de cada planta (con su precio); sin él, solo el número de planta si hay dos. */
    tituloPlanta?: (planta: number, plantas: number) => string
  } = $props()

  const lengua = usarIdioma()
  const plantas = $derived(plantasDe(croquis))
  const rejilla = $derived(rejillas(croquis))
  const indice = $derived(indexar(croquis))

  const celdas = (planta: number) => {
    const r = rejilla[planta]!
    const pasillo = new Set(columnasPasillo(croquis, planta, r))
    return { r, pasillo }
  }

  const etiqueta = (a: AsientoCroquis, e: EstadoAsiento) =>
    `${lengua.t('croquis.asiento', { numero: a.numero })}: ${
      e === 'seleccionado' ? lengua.t('croquis.seleccionado') : e === 'disponible' ? lengua.t('croquis.disponible') : lengua.t('croquis.ocupado')
    }`
</script>

<div class="flex flex-wrap items-start justify-center gap-6">
  {#each plantas as planta (planta)}
    {@const { r, pasillo } = celdas(planta)}
    <section class="flex flex-col items-center gap-2">
      {#if tituloPlanta || plantas.length > 1}
        <h4 class="text-sm font-semibold text-grava">
          {tituloPlanta ? tituloPlanta(planta, plantas.length) : lengua.t('croquis.planta', { n: planta })}
        </h4>
      {/if}
      <div class="bus rounded-[1.75rem_1.75rem_1rem_1rem] border-2 border-linea-2 bg-papel p-3 pt-4">
        <div
          class="grid gap-1.5"
          style="grid-template-columns: {Array.from({ length: r.columnas }, (_, i) => (pasillo.has(i + 1) ? '1.25rem' : '2.75rem')).join(' ')}"
        >
          {#each { length: r.filas } as _, f (f)}
            {#each { length: r.columnas } as __, c (c)}
              {@const el = indice.get(`${planta}:${f + 1}:${c + 1}`)}
              {#if el && esAsiento(el)}
                {@const e = estado(el)}
                {@const libre = e === 'disponible' || e === 'seleccionado'}
                <button
                  type="button"
                  class="asiento asiento--{libre ? e : e === 'bloqueado' ? 'bloqueado' : 'ocupado'}"
                  disabled={!libre}
                  aria-pressed={e === 'seleccionado'}
                  aria-label={etiqueta(el, e)}
                  onclick={() => alTocar(el)}
                >
                  <span class="cifras">{el.numero}</span>
                </button>
              {:else if el?.tipo === 'chofer'}
                <span class="grid size-11 place-items-center text-grava" title={lengua.t('croquis.chofer')}><Icono nombre="volante" tam={24} etiqueta={lengua.t('croquis.chofer')} /></span>
              {:else if el?.tipo === 'puerta'}
                <span class="grid size-11 place-items-center text-grava" title={lengua.t('croquis.puerta')}><Icono nombre="puerta" tam={22} etiqueta={lengua.t('croquis.puerta')} /></span>
              {:else}
                <span class="size-11" aria-hidden="true"></span>
              {/if}
            {/each}
          {/each}
        </div>
      </div>
    </section>
  {/each}
</div>

<style>
  .asiento {
    display: grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    border: 1.5px solid var(--color-linea-2);
    border-top-width: 6px;
    border-radius: 0.75rem 0.75rem 0.5rem 0.5rem;
    background: var(--color-papel);
    color: var(--color-tinta);
    font-size: 0.875rem;
    font-weight: 600;
    cursor: pointer;
    transition:
      background-color 0.12s,
      border-color 0.12s,
      transform 0.12s;
  }
  .asiento--disponible:hover {
    border-color: var(--color-flota-2);
    background: var(--color-flota-suave);
  }
  .asiento:active:not(:disabled) {
    transform: scale(0.94);
  }
  .asiento--seleccionado {
    border-color: var(--color-flota);
    background: var(--color-flota);
    color: var(--color-papel);
  }
  .asiento--ocupado {
    border-color: var(--color-linea);
    background: repeating-linear-gradient(135deg, var(--color-linea) 0 3px, transparent 3px 7px), var(--color-cielo);
    color: transparent;
    cursor: not-allowed;
  }
  .asiento--bloqueado {
    border-style: dashed;
    border-top-style: solid;
    color: var(--color-linea-2);
    cursor: not-allowed;
  }
  @media (prefers-reduced-motion: reduce) {
    .asiento {
      transition: none;
    }
  }
</style>
