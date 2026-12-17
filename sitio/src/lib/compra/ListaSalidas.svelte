<script lang="ts">
  /**
   * Un sentido del viaje (ida o regreso): su encabezado, la tira de fechas y,
   * debajo, sus salidas como boletos que se abren con el croquis. Todo en la
   * misma página: se elige el día y las salidas aparecen sin abrir nada.
   */
  import { tick } from 'svelte'
  import { ErrorPublico } from '#lib/dominio/api.ts'
  import { diaISO, diaLargo, sumarDias } from '#lib/dominio/modelo.ts'
  import { nombreCorto } from '#lib/dominio/recorrido.ts'
  import type { Salida } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import CroquisSalida from './CroquisSalida.svelte'
  import TarjetaSalida from './TarjetaSalida.svelte'
  import TiraFechas from './TiraFechas.svelte'
  import { viaje, type Sentido } from './viaje.svelte.ts'

  let { sentido, paso }: { sentido: Sentido; paso?: number } = $props()
  const lengua = usarIdioma()
  const lista = $derived(viaje.listas[sentido])
  const b = viaje.busqueda
  const dia = $derived(sentido === 'ida' ? b.fecha : b.regreso)
  const minimo = $derived(sentido === 'regreso' && b.fecha ? b.fecha : diaISO(new Date()))
  const [desde, hasta] = $derived(sentido === 'ida' ? [b.origen, b.destino] : [b.destino, b.origen])
  const nombre = (id: number | null) => nombreCorto(id ? viaje.nombres[id] : '')
  const cargando = $derived(viaje.cargandoLista(sentido))
  const mensajeError = $derived(lista.error ? lengua.error(new ErrorPublico(lista.error.mensaje, lista.error.codigo, 0)).titulo : '')

  function elegidaEn(s: Salida): string | null {
    const e = viaje.elegida[sentido]
    return e && e.salida.id === s.id && e.salida.trayecto === s.trayecto ? e.asientos.map((a) => a.numero).join(', ') : null
  }

  async function alternar(s: Salida) {
    viaje.abrir(sentido, s.id)
    if (viaje.abierta[sentido] !== s.id) return
    await tick()
    document.getElementById(`salida-${s.id}-${s.trayecto}-cab`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }
</script>

<section class="flex flex-col gap-4" aria-labelledby="sentido-{sentido}">
  <header class="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
    <h2 id="sentido-{sentido}" class="flex items-baseline gap-2 text-xl font-bold text-flota">
      {#if paso}<span class="hora text-2xl text-naranja-2">{paso}</span>{/if}
      <span>{lengua.t(`salidas.${sentido}`)}</span>
      <span class="text-base font-medium text-grava">{nombre(desde)} – {nombre(hasta)}</span>
    </h2>
    {#if dia}<p class="text-sm font-medium first-letter:uppercase">{diaLargo(dia, lengua.region)}</p>{/if}
  </header>

  <TiraFechas
    {dia}
    {minimo}
    etiqueta={lengua.t(sentido === 'ida' ? 'buscador.fechaIda' : 'buscador.fechaRegreso')}
    alElegir={(d) => viaje.ponerFecha(sentido, d)}
  />

  {#if !dia}
    <p class="text-grava">{lengua.t('salidas.elijaDia')}</p>
  {:else if cargando && !lista.salidas.length}
    <ul class="flex flex-col gap-3" role="status" aria-label={lengua.t('salidas.cargando')}>
      {#each { length: 3 } as _, i (i)}
        <li class="h-28 animate-pulse rounded-boleto border border-linea bg-papel"></li>
      {/each}
    </ul>
  {:else if lista.error}
    <div class="aviso aviso-error flex flex-wrap items-center justify-between gap-3" role="alert">
      <span>{mensajeError}</span>
      <button type="button" class="btn btn-texto" onclick={() => viaje.cargar(sentido)}>{lengua.t('comun.reintentar')}</button>
    </div>
  {:else if !lista.salidas.length}
    <div class="flex flex-col items-start gap-3 rounded-boleto border border-dashed border-linea-2 bg-papel p-5" role="status">
      <p>{lengua.t('salidas.ninguna')}</p>
      <button type="button" class="btn btn-linea" onclick={() => viaje.ponerFecha(sentido, sumarDias(dia, 1))}>
        {lengua.t('salidas.diaSiguiente')}<Icono nombre="flecha-der" tam={18} />
      </button>
    </div>
  {:else}
    <ul class="flex flex-col gap-3 transition-opacity {cargando ? 'opacity-60' : ''}" aria-busy={cargando}>
      {#each lista.salidas as s (`${s.id}-${s.trayecto}`)}
        <li>
          <TarjetaSalida {s} abierta={viaje.abierta[sentido] === s.id} elegida={elegidaEn(s)} alAlternar={() => alternar(s)}>
            <CroquisSalida {sentido} salida={s} />
          </TarjetaSalida>
        </li>
      {/each}
    </ul>
  {/if}
</section>
