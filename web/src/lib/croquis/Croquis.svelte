<script lang="ts" module>
  import type { EstadoAsiento } from '#lib/dominio/croquis/types.ts'

  /** Cómo se lee cada estado (lectores de pantalla y leyenda). */
  export const NOMBRE_ESTADO: Record<EstadoAsiento, string> = {
    disponible: 'libre',
    seleccionado: 'elegido',
    bloqueado: 'sin tarifa en este tramo',
    ocupado: 'vendido en estación',
    'ocupado-web': 'vendido en la página',
    'ocupado-agencia': 'vendido por agencia',
    cortesia: 'cortesía',
    voucher: 'voucher',
    reservado: 'apartado en la página',
    'recomendado-ocupado': 'libre, conviene venderlo',
    'recomendado-ocupado-web': 'libre, conviene venderlo',
    'recomendado-ocupado-agencia': 'libre, conviene venderlo',
    'recomendado-cortesia': 'libre, conviene venderlo',
    'recomendado-voucher': 'libre, conviene venderlo',
    'recomendado-reservado': 'libre, conviene venderlo',
  }

  /** La clase visual de un estado: los recomendados se ven como libres que laten. */
  export const tonoDe = (e: EstadoAsiento) => (e.startsWith('recomendado-') ? 'recomendado' : e)
</script>

<script lang="ts">
  /**
   * El bus visto desde arriba, frente arriba: asientos en su fila y columna,
   * pasillo, chofer y puertas. Quien lo usa decide el estado de cada asiento.
   * Libre y elegido son botones; un ocupado, si se puede inspeccionar, abre
   * su detalle.
   */
  import { columnasPasillo, esAsiento, plantasDe, rejillas } from '#lib/dominio/croquis/model.ts'
  import { ESTADOS_NO_SELECCIONABLES, type AsientoCroquis, type ElementoCroquis } from '#lib/dominio/croquis/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import './asientos.css'

  let {
    elementos,
    estado = () => 'disponible',
    interactivo = false,
    inspeccionable = false,
    tam = 'md',
    onasiento,
    onocupado,
  }: {
    elementos: readonly ElementoCroquis[]
    estado?: (a: AsientoCroquis) => EstadoAsiento
    interactivo?: boolean
    inspeccionable?: boolean
    tam?: 'sm' | 'md'
    onasiento?: (a: AsientoCroquis) => void
    onocupado?: (a: AsientoCroquis, ancla: HTMLElement) => void
  } = $props()

  const plantas = $derived(plantasDe(elementos))
  const marcos = $derived(rejillas(elementos, {}, plantas))
  /** Desfase del parpadeo de los recomendados: todos laten juntos aunque empiecen en momentos distintos. */
  const compas = () => `-${Math.round(performance.now() % 2000)}ms`
  const libre = (e: EstadoAsiento) => e === 'disponible' || e === 'seleccionado' || e === 'bloqueado' || e.startsWith('recomendado-')

  function nombrePlanta(p: number) {
    if (plantas.length === 1) return null
    return p === 1 ? 'Planta baja' : 'Planta alta'
  }

  function pulsar(a: AsientoCroquis, e: EstadoAsiento, ev: MouseEvent) {
    if (!libre(e)) {
      if (inspeccionable) onocupado?.(a, ev.currentTarget as HTMLElement)
      return
    }
    if (!ESTADOS_NO_SELECCIONABLES.includes(e)) onasiento?.(a)
  }
</script>

<div class="flex flex-wrap items-start justify-center gap-6 croquis-{tam}">
  {#each plantas as planta (planta)}
    {@const marco = marcos[planta] ?? { filas: 1, columnas: 5 }}
    {@const pasillos = columnasPasillo(elementos, planta, marco)}
    {@const nombre = nombrePlanta(planta)}
    <section class="flex flex-col items-center gap-2" aria-label={nombre ?? 'Asientos del bus'}>
      {#if nombre}<h4 class="text-xs font-semibold text-tinta-3">{nombre}</h4>{/if}
      <div class="bus">
        <div
          class="grid gap-[var(--hueco)]"
          style:grid-template-columns="repeat({marco.columnas}, var(--celda))"
          style:grid-template-rows="repeat({marco.filas}, var(--celda))">
          {#each pasillos as c (c)}
            <span class="pasillo" style:grid-column={c} style:grid-row="1 / span {marco.filas}" aria-hidden="true"></span>
          {/each}
          {#each elementos.filter((x) => x.planta === planta) as el (`${el.planta}:${el.fila}:${el.columna}`)}
            {#if esAsiento(el)}
              {@const e = estado(el)}
              {@const boton = interactivo || (inspeccionable && !libre(e))}
              {@const etiqueta = `Asiento ${el.numero}${el.clase === 'B' ? ', clase B' : ''}, ${NOMBRE_ESTADO[e]}`}
              {#if boton}
                <button
                  type="button"
                  class="asiento t-{tonoDe(e)}"
                  class:clase-b={el.clase === 'B'}
                  class:parpadeo-recomendado={e.startsWith('recomendado-')}
                  style:animation-delay={e.startsWith('recomendado-') ? compas() : undefined}
                  style:grid-column={el.columna}
                  style:grid-row={el.fila}
                  aria-label={etiqueta}
                  title={etiqueta}
                  aria-pressed={e === 'seleccionado'}
                  disabled={libre(e) ? e === 'bloqueado' || !interactivo : !inspeccionable}
                  data-asiento={el.id ?? undefined}
                  onclick={(ev) => pulsar(el, e, ev)}>
                  <span class="letrero">{el.numero}</span>
                </button>
              {:else}
                <span class="asiento t-{tonoDe(e)}" class:clase-b={el.clase === 'B'} style:grid-column={el.columna} style:grid-row={el.fila} role="img" aria-label={etiqueta} title={etiqueta}>
                  <span class="letrero">{el.numero}</span>
                </span>
              {/if}
            {:else}
              <span class="senal" style:grid-column={el.columna} style:grid-row={el.fila} role="img" aria-label={el.tipo === 'chofer' ? 'Chofer' : 'Puerta'} title={el.tipo === 'chofer' ? 'Chofer' : 'Puerta'}>
                <Icono nombre={el.tipo === 'chofer' ? 'trip-origin' : 'door-front-outline'} tam={18} />
              </span>
            {/if}
          {/each}
        </div>
      </div>
    </section>
  {/each}
</div>

<style>
  .croquis-md {
    --celda: 2.6rem;
    --hueco: 0.3rem;
  }
  .croquis-sm {
    --celda: 1.9rem;
    --hueco: 0.2rem;
  }
  /* La carrocería: el parabrisas es el borde grueso de arriba. */
  .bus {
    position: relative;
    padding: 1.1rem 0.7rem 0.8rem;
    border: 1.5px solid var(--linea-2);
    border-top-width: 5px;
    border-radius: 1.4rem 1.4rem 0.8rem 0.8rem;
    background: var(--papel);
  }
  .pasillo {
    margin: 0 18%;
    border-radius: 99px;
    background: repeating-linear-gradient(to bottom, var(--linea) 0 2px, transparent 2px 10px);
    opacity: 0.8;
  }
  .senal {
    display: grid;
    place-items: center;
    color: var(--tinta-3);
  }
</style>
