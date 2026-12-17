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
   *
   * `tablero` (la venta): el bus se ve como en la pantalla de un tablero de
   * auto, los asientos ocupados y el elegido llevan a alguien sentado, y al
   * elegir un asiento un pasajero camina desde la puerta hasta él (al
   * soltarlo, vuelve). `despedir` hace salir a los de asientos anulados.
   */
  import { onDestroy, tick } from 'svelte'
  import { SvelteSet } from 'svelte/reactivity'
  import { columnasPasillo, esAsiento, plantasDe, rejillas } from '#lib/dominio/croquis/model.ts'
  import { ESTADOS_NO_SELECCIONABLES, type AsientoCroquis, type ElementoCroquis } from '#lib/dominio/croquis/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Persona from './Persona.svelte'
  import { animarPasajero, camino, factorMovimiento, pasos, type Pasajero, type Punto } from './recorrido.ts'
  import './asientos.css'

  let {
    elementos,
    estado = () => 'disponible',
    interactivo = false,
    inspeccionable = false,
    tam = 'md',
    tablero = false,
    onasiento,
    onocupado,
  }: {
    elementos: readonly ElementoCroquis[]
    estado?: (a: AsientoCroquis) => EstadoAsiento
    interactivo?: boolean
    inspeccionable?: boolean
    tam?: 'sm' | 'md'
    /** Aire de tablero, personas sentadas y pasajeros que caminan (la venta). */
    tablero?: boolean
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
    if (ESTADOS_NO_SELECCIONABLES.includes(e)) return
    // Si va a entrar alguien, el asiento espera vacío desde ya (sin un parpadeo de la persona).
    const espera = tablero && e !== 'seleccionado' && a.id != null && !llegando.has(a.id) && factorMovimiento() > 0
    if (espera) llegando.add(a.id!)
    onasiento?.(a)
    if (tablero) void tick().then(() => alCambiarSeleccion(a, e, espera))
  }

  // ── Tablero: quién va sentado y quién camina ──────────────────────────
  /** Las carrocerías por planta: ahí camina el pasajero. */
  const capas = $state<Record<number, HTMLElement | undefined>>({})
  /** Asientos elegidos cuyo pasajero aún camina: se sientan al llegar. */
  const llegando = new SvelteSet<number>()
  /** Recién sentados: la persona aparece con un fundido corto. */
  const sentados = new SvelteSet<number>()
  const caminando = new Map<number, Pasajero>()

  const conPersona = (a: AsientoCroquis, e: EstadoAsiento) => tablero && (e === 'seleccionado' || !libre(e)) && !(a.id != null && llegando.has(a.id))

  /** Color de quien camina: el fuerte del estado de su asiento. */
  const COLOR: Partial<Record<EstadoAsiento, string>> = {
    seleccionado: 'var(--jade)',
    ocupado: 'var(--canal-estacion)',
    'ocupado-web': 'var(--canal-web)',
    'ocupado-agencia': 'var(--canal-agencia)',
    reservado: 'var(--preventa)',
    cortesia: 'var(--canal-estacion)',
    voucher: 'var(--tinta-2)',
  }

  const centro = (el: HTMLElement): Punto => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 })

  /** De la puerta más cercana de su planta al asiento, por el pasillo; sin puerta (planta alta), desde el frente del pasillo, como por la escalera. */
  function recorridoHasta(a: AsientoCroquis) {
    const capa = capas[a.planta]
    const destino = capa?.querySelector<HTMLElement>(`[data-celda="${a.planta}:${a.fila}:${a.columna}"]`)
    // Sin medidas (oculto, o sin navegador de verdad) no hay por dónde caminar.
    if (!capa || !destino?.offsetWidth) return null
    const asiento = centro(destino)
    const puerta = elementos
      .filter((x) => x.tipo === 'puerta' && x.planta === a.planta)
      .sort((x, y) => Math.hypot(x.fila - a.fila, x.columna - a.columna) - Math.hypot(y.fila - a.fila, y.columna - a.columna))[0]
    const celdaPuerta = puerta ? capa.querySelector<HTMLElement>(`[data-celda="${puerta.planta}:${puerta.fila}:${puerta.columna}"]`) : null
    const pasillo = [...capa.querySelectorAll<HTMLElement>('[data-pasillo]')].map((p) => p.offsetLeft + p.offsetWidth / 2).sort((x, y) => Math.abs(x - asiento.x) - Math.abs(y - asiento.x))[0] ?? null
    const inicio = celdaPuerta ? centro(celdaPuerta) : { x: pasillo ?? asiento.x, y: 0 }
    return { capa, puntos: camino(inicio, asiento, pasillo), celda: destino.offsetWidth }
  }

  /** Un pasajero camina hacia su asiento (`entra`) o desde él hasta la puerta. Devuelve si camina. */
  function caminar(a: AsientoCroquis, entra: boolean, estado: EstadoAsiento): boolean {
    const factor = factorMovimiento()
    if (a.id == null || factor === 0) return false
    const r = recorridoHasta(a)
    if (!r) return false
    const { pasos: recorrido, largo } = pasos(entra ? r.puntos : [...r.puntos].reverse(), r.celda * 0.35, { alInicio: !entra, alFinal: entra })
    const pasajero = animarPasajero(r.capa, recorrido, { entra, celda: r.celda, largo, color: COLOR[estado] ?? 'var(--canal-estacion)', factor })
    if (!pasajero) return false
    const id = a.id
    caminando.set(id, pasajero)
    void pasajero.terminado.then(() => {
      if (caminando.get(id) !== pasajero) return
      caminando.delete(id)
      if (llegando.delete(id)) {
        sentados.add(id)
        setTimeout(() => sentados.delete(id), 400)
      }
    })
    return true
  }

  /** Tras un clic: si quedó elegido, el pasajero entra; si se soltó, se levanta y sale. */
  function alCambiarSeleccion(a: AsientoCroquis, antes: EstadoAsiento, espera: boolean) {
    if (a.id == null) return
    const ahora = estado(a)
    if ((antes === 'seleccionado') === (ahora === 'seleccionado')) {
      // No se eligió (otro vendedor lo tomó, no hay cupo): nadie entra.
      if (espera) llegando.delete(a.id)
      return
    }
    const enCamino = caminando.get(a.id)
    if (enCamino) {
      caminando.delete(a.id)
      llegando.delete(a.id)
      enCamino.quitar()
      // Iba entrando y se soltó: no llegó a sentarse, nadie se levanta.
      if (ahora !== 'seleccionado') return
    }
    if (ahora === 'seleccionado') {
      llegando.add(a.id)
      if (!caminar(a, true, 'seleccionado')) llegando.delete(a.id)
    } else {
      caminar(a, false, 'seleccionado')
    }
  }

  /**
   * Los pasajeros de estos asientos se levantan y salen por la puerta: se
   * anularon sus boletos. `estado` es como se veía el asiento ocupado (su color).
   */
  export function despedir(asientos: readonly { asiento: number; estado: EstadoAsiento }[]) {
    if (!tablero) return
    for (const { asiento, estado: antes } of asientos) {
      const a = elementos.find((x): x is AsientoCroquis => esAsiento(x) && x.id === asiento)
      if (!a) continue
      caminando.get(asiento)?.quitar()
      caminando.delete(asiento)
      llegando.delete(asiento)
      caminar(a, false, antes)
    }
  }

  onDestroy(() => {
    for (const p of caminando.values()) p.quitar()
  })
</script>

<div class="flex flex-wrap items-start justify-center gap-6 croquis-{tam}">
  {#each plantas as planta (planta)}
    {@const marco = marcos[planta] ?? { filas: 1, columnas: 5 }}
    {@const pasillos = columnasPasillo(elementos, planta, marco)}
    {@const nombre = nombrePlanta(planta)}
    <section class="flex flex-col items-center gap-2" aria-label={nombre ?? 'Asientos del bus'}>
      {#if nombre}<h4 class="text-xs font-semibold text-tinta-3">{nombre}</h4>{/if}
      <div class="bus" class:tablero bind:this={capas[planta]}>
        {#if tablero}
          {#each ['di', 'dd', 'ti', 'td'] as r (r)}<span class="rueda rueda-{r}" aria-hidden="true"></span>{/each}
          {#each ['faro-i', 'faro-d', 'piloto-i', 'piloto-d'] as l (l)}<span class="luz luz-{l}" aria-hidden="true"></span>{/each}
        {/if}
        <div
          class="grid gap-[var(--hueco)]"
          style:grid-template-columns="repeat({marco.columnas}, var(--celda))"
          style:grid-template-rows="repeat({marco.filas}, var(--celda))">
          {#each pasillos as c (c)}
            <span class="pasillo" data-pasillo style:grid-column={c} style:grid-row="1 / span {marco.filas}" aria-hidden="true"></span>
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
                  class:con-persona={conPersona(el, e)}
                  style:animation-delay={e.startsWith('recomendado-') ? compas() : undefined}
                  style:grid-column={el.columna}
                  style:grid-row={el.fila}
                  aria-label={etiqueta}
                  title={etiqueta}
                  aria-pressed={e === 'seleccionado'}
                  disabled={libre(e) ? e === 'bloqueado' || !interactivo : !inspeccionable}
                  data-asiento={el.id ?? undefined}
                  data-celda="{el.planta}:{el.fila}:{el.columna}"
                  onclick={(ev) => pulsar(el, e, ev)}>
                  {#if conPersona(el, e)}<Persona llega={el.id != null && sentados.has(el.id)} />{/if}
                  <span class="letrero">{el.numero}</span>
                </button>
              {:else}
                <span class="asiento t-{tonoDe(e)}" class:clase-b={el.clase === 'B'} class:con-persona={conPersona(el, e)} style:grid-column={el.columna} style:grid-row={el.fila} data-celda="{el.planta}:{el.fila}:{el.columna}" role="img" aria-label={etiqueta} title={etiqueta}>
                  {#if conPersona(el, e)}<Persona />{/if}
                  <span class="letrero">{el.numero}</span>
                </span>
              {/if}
            {:else}
              <span class="senal" data-celda="{el.planta}:{el.fila}:{el.columna}" style:grid-column={el.columna} style:grid-row={el.fila} role="img" aria-label={el.tipo === 'chofer' ? 'Chofer' : 'Puerta'} title={el.tipo === 'chofer' ? 'Chofer' : 'Puerta'}>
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
  /*
   * Tablero: la carrocería como en la pantalla de un auto moderno. Vidrio con
   * un brillo del acento, pasillo encendido, ruedas y luces apenas marcadas.
   */
  .bus.tablero {
    isolation: isolate;
    margin-inline: 0.4rem;
    border-color: color-mix(in oklch, var(--jade) 22%, var(--linea-2));
    border-top-color: color-mix(in oklch, var(--jade) 40%, var(--linea-2));
    background:
      radial-gradient(120% 60% at 50% 0%, color-mix(in oklch, var(--jade) 9%, transparent), transparent 70%),
      linear-gradient(to bottom, var(--papel), color-mix(in oklch, var(--anden) 60%, var(--papel)));
    box-shadow:
      inset 0 1px 0 color-mix(in oklch, var(--papel) 70%, transparent),
      0 14px 30px -20px color-mix(in oklch, var(--jade) 55%, transparent);
  }
  .tablero .pasillo {
    justify-self: center;
    width: 2px;
    margin: 0;
    opacity: 1;
    background: linear-gradient(to bottom, transparent, color-mix(in oklch, var(--jade) 55%, transparent) 8% 92%, transparent);
    box-shadow: 0 0 6px color-mix(in oklch, var(--jade) 35%, transparent);
  }
  .rueda {
    position: absolute;
    z-index: -1;
    width: 0.35rem;
    height: calc(var(--celda) * 0.95);
    border-radius: 0.2rem;
    background: color-mix(in oklch, var(--tinta) 70%, transparent);
  }
  .rueda-di,
  .rueda-ti {
    left: -0.3rem;
  }
  .rueda-dd,
  .rueda-td {
    right: -0.3rem;
  }
  .rueda-di,
  .rueda-dd {
    top: 14%;
  }
  .rueda-ti,
  .rueda-td {
    bottom: 12%;
  }
  .luz {
    position: absolute;
    width: 0.7rem;
    height: 0.22rem;
    border-radius: 99px;
  }
  .luz-faro-i,
  .luz-faro-d {
    top: -0.2rem;
    background: oklch(0.97 0.02 230);
    box-shadow: 0 -2px 8px oklch(0.85 0.09 230 / 0.75);
  }
  .luz-piloto-i,
  .luz-piloto-d {
    bottom: -0.15rem;
    background: var(--rojo);
    box-shadow: 0 2px 7px color-mix(in oklch, var(--rojo) 55%, transparent);
  }
  .luz-faro-i,
  .luz-piloto-i {
    left: 1.1rem;
  }
  .luz-faro-d,
  .luz-piloto-d {
    right: 1.1rem;
  }
  .senal {
    display: grid;
    place-items: center;
    color: var(--tinta-3);
  }
</style>
