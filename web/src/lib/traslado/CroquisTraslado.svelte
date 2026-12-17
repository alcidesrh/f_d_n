<script lang="ts">
  /**
   * Un lado del traslado (ADR-079): el croquis del bus con dónde está cada
   * boleto según el plan de la pantalla. Un asiento con boletos se toca para
   * elegirlo y se arrastra a otro asiento, de este croquis o del otro.
   * Marcas: el número que tenía el boleto si llegó de otro lugar, «×2» si el
   * asiento lleva varios boletos en tramos distintos y «!» si «Mover» no pudo
   * pasarlo.
   */
  import { columnasPasillo, esAsiento, plantasDe, rejillas } from '#lib/dominio/croquis/model.ts'
  import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
  import { asientosDe, boletosEn, inicial, reservadoEn, type Lugar, type Plan } from '#lib/dominio/traslado/plan.ts'
  import type { BoletoTraslado, Lado, VistaTraslado } from '#lib/dominio/traslado/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import '#lib/croquis/asientos.css'

  let {
    vista,
    plan,
    lado,
    titulo,
    seleccion,
    conflictos,
    arrastrando,
    sobre,
    editable,
    ontocar,
    onarrastrar,
  }: {
    vista: VistaTraslado
    plan: Plan
    lado: Lado
    titulo: string
    /** Asientos elegidos: `lado:asiento`. */
    seleccion: ReadonlySet<string>
    /** Boletos que «Mover» no pudo pasar. */
    conflictos: ReadonlySet<number>
    arrastrando: Lugar | null
    sobre: Lugar | null
    editable: boolean
    ontocar: (l: Lugar) => void
    onarrastrar: (e: PointerEvent, l: Lugar) => void
  } = $props()

  const datos = $derived(vista[lado])
  const asientos = $derived(asientosDe(vista, lado))
  const plantas = $derived(plantasDe(datos.croquis))
  const marcos = $derived(rejillas(datos.croquis, {}, plantas))
  const origenes = $derived(inicial(vista))

  const lugar = (a: AsientoCroquis): Lugar => ({ lado, asiento: a.id! })

  /** Boletos por asiento de este lado, según el plan. */
  const porAsiento = $derived.by(() => {
    const m = new Map<number, BoletoTraslado[]>()
    for (const a of asientos) {
      const b = boletosEn(vista, plan, lugar(a))
      if (b.length) m.set(a.id!, b)
    }
    return m
  })
  const enAsiento = (a: AsientoCroquis) => porAsiento.get(a.id!) ?? []

  /** El número que tenía el boleto si llegó a este asiento desde otro lugar. */
  function antes(a: AsientoCroquis): string | null {
    const llegados = enAsiento(a).filter((b) => {
      const o = origenes.get(b.id)!
      return o.lado !== lado || o.asiento !== a.id
    })
    return llegados.length ? [...new Set(llegados.map((b) => b.numero))].join(',') : null
  }
  const enConflicto = (a: AsientoCroquis) => enAsiento(a).some((b) => conflictos.has(b.id))

  function tono(a: AsientoCroquis): string {
    if (seleccion.has(`${lado}:${a.id}`)) return 'seleccionado'
    const b = enAsiento(a)
    if (b.length) return b[0]!.canal === 'web' ? 'ocupado-web' : b[0]!.canal === 'agencia' ? 'ocupado-agencia' : 'ocupado'
    if (reservadoEn(vista, lugar(a))) return 'reservado'
    return 'disponible'
  }

  function descripcion(a: AsientoCroquis): string {
    const b = enAsiento(a)
    if (!b.length) return reservadoEn(vista, lugar(a)) ? `Asiento ${a.numero}, apartado en la página web` : `Asiento ${a.numero}, libre`
    return [
      `Asiento ${a.numero}`,
      ...b.map((x) => `${x.pasajero}, ${x.trayecto}, boleto ${x.id}${x.numero !== a.numero || origenes.get(x.id)!.lado !== lado ? `, antes en el ${x.numero}` : ''}`),
    ].join('. ')
  }

  const aqui = (l: Lugar | null, a: AsientoCroquis) => !!l && l.lado === lado && l.asiento === a.id
  const fecha = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
</script>

<section class="flex min-w-0 flex-col gap-3" data-lado={lado} aria-label={titulo}>
  <header class="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
    <div class="min-w-0">
      <p class="text-sm text-tinta-3">{titulo}</p>
      <p class="text-lg font-semibold">Bus {datos.bus.codigo}{#if datos.salida}<span class="font-normal text-tinta-2">, salida {datos.salida.id}</span>{/if}</p>
      {#if datos.salida}<p class="text-sm text-tinta-2 first-letter:uppercase">{fecha(datos.salida.fecha)}, {datos.salida.ruta}</p>{/if}
    </div>
    <p class="text-sm text-tinta-2"><span class="letrero text-xl font-bold text-tinta tabular-nums">{porAsiento.size}</span> de {asientos.length} ocupados</p>
  </header>

  <div class="flex flex-wrap items-start justify-center gap-6 overflow-x-auto rounded-lg p-2 transition-colors croquis-md {sobre?.lado === lado ? 'bg-jade-suave' : ''}">
    {#each plantas as planta (planta)}
      {@const marco = marcos[planta] ?? { filas: 1, columnas: 5 }}
      {@const pasillos = columnasPasillo(datos.croquis, planta, marco)}
      <div class="flex flex-col items-center gap-2">
        {#if plantas.length > 1}<p class="text-xs font-semibold text-tinta-3">{planta === 1 ? 'Planta baja' : 'Planta alta'}</p>{/if}
        <div class="bus">
          <div class="grid gap-[var(--hueco)]" style:grid-template-columns="repeat({marco.columnas}, var(--celda))" style:grid-template-rows="repeat({marco.filas}, var(--celda))">
            {#each pasillos as c (c)}<span class="pasillo" style:grid-column={c} style:grid-row="1 / span {marco.filas}" aria-hidden="true"></span>{/each}
            {#each datos.croquis.filter((x) => x.planta === planta) as el (`${el.planta}:${el.fila}:${el.columna}`)}
              {#if esAsiento(el)}
                {@const t = tono(el)}
                {@const hay = enAsiento(el).length}
                {@const marca = antes(el)}
                {@const choca = enConflicto(el)}
                <button
                  type="button"
                  class="asiento t-{t}"
                  class:clase-b={el.clase === 'B'}
                  class:movil={editable && hay > 0}
                  class:arrastrado={aqui(arrastrando, el)}
                  class:destino={aqui(sobre, el) && !aqui(arrastrando, el)}
                  class:llego={!!marca}
                  class:choca
                  style:grid-column={el.columna}
                  style:grid-row={el.fila}
                  data-asiento={el.id ?? undefined}
                  aria-label={descripcion(el)}
                  title={descripcion(el)}
                  aria-pressed={t === 'seleccionado'}
                  disabled={!editable || el.id == null}
                  onpointerdown={(e) => editable && el.id != null && hay > 0 && onarrastrar(e, lugar(el))}
                  onclick={() => el.id != null && ontocar(lugar(el))}>
                  <span class="letrero">{el.numero}</span>
                  {#if marca}<span class="marca antes" aria-hidden="true">{marca}</span>{/if}
                  {#if hay > 1}<span class="marca varios" aria-hidden="true">×{hay}</span>{/if}
                  {#if choca}<span class="marca conflicto" aria-hidden="true">!</span>{/if}
                </button>
              {:else}
                <span class="senal" style:grid-column={el.columna} style:grid-row={el.fila} role="img" aria-label={el.tipo === 'chofer' ? 'Chofer' : 'Puerta'}>
                  <Icono nombre={el.tipo === 'chofer' ? 'trip-origin' : 'door-front-outline'} tam={18} />
                </span>
              {/if}
            {/each}
          </div>
        </div>
      </div>
    {/each}
  </div>
</section>

<style>
  .croquis-md {
    --celda: 2.6rem;
    --hueco: 0.3rem;
  }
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
  .asiento:disabled {
    cursor: default;
  }
  .movil {
    cursor: grab;
    touch-action: none;
  }
  .arrastrado {
    opacity: 0.35;
  }
  .destino {
    outline: 2px dashed var(--jade);
    outline-offset: 2px;
  }
  .llego {
    outline: 2px solid color-mix(in srgb, var(--jade) 70%, transparent);
    outline-offset: 2px;
  }
  .choca {
    outline: 2px solid var(--rojo);
    outline-offset: 2px;
  }
  .marca {
    position: absolute;
    display: grid;
    place-items: center;
    min-width: 1.05rem;
    height: 1.05rem;
    padding: 0 0.2rem;
    border-radius: 99px;
    font-size: 0.62rem;
    font-weight: 700;
    line-height: 1;
    pointer-events: none;
  }
  .antes {
    top: -0.4rem;
    left: -0.4rem;
    background: var(--jade);
    color: var(--sobre-jade);
  }
  .varios {
    right: -0.4rem;
    bottom: -0.4rem;
    background: var(--asfalto);
    color: oklch(0.932 0.006 197);
  }
  .conflicto {
    top: -0.4rem;
    right: -0.4rem;
    background: var(--rojo);
    color: var(--papel);
  }
</style>
