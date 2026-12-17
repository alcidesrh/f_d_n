<script lang="ts">
  /**
   * A dónde pasa un asiento (o dónde se agrega uno) al modificar o agendar:
   * ruta, día, salida y asiento en el croquis en vivo. Cambiar de clase es
   * elegir un asiento de la otra clase. Con `precio` (agendar un pospuesto)
   * solo se eligen asientos de ese precio. No aparta nada: eso pasa al confirmar.
   */
  import { onMount } from 'svelte'
  import Asientos from '#lib/compra/Asientos.svelte'
  import SelectorEstacion from '#lib/compra/SelectorEstacion.svelte'
  import TiraFechas from '#lib/compra/TiraFechas.svelte'
  import * as api from '#lib/dominio/api.ts'
  import type { AsientoCroquis } from '#lib/dominio/croquis/types.ts'
  import { diaISO, estadoEnMapa, hora, porDepartamento, quetzales } from '#lib/dominio/modelo.ts'
  import type { AsientoDestino } from '#lib/dominio/modificacion.ts'
  import { suscribir } from '#lib/dominio/tiempoReal.ts'
  import type { Estacion, Salida, SalidaPublico } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    origen: origenInicial,
    destino: destinoInicial,
    dia: diaInicial,
    tomados,
    precio,
    alElegir,
  }: {
    /** Ruta y día de partida: los del asiento que se cambia (o los del viaje). */
    origen: number
    destino: number
    dia: string
    /** `salida-asiento` ya elegidos en esta modificación: no se eligen dos veces. */
    tomados: ReadonlySet<string>
    /** Centavos: solo se eligen asientos de este precio. */
    precio?: number
    alElegir: (a: AsientoDestino) => void
  } = $props()

  const lengua = usarIdioma()
  const hoy = diaISO(new Date())
  // svelte-ignore state_referenced_locally
  let origen = $state<number | null>(origenInicial)
  // svelte-ignore state_referenced_locally
  let destino = $state<number | null>(destinoInicial)
  // svelte-ignore state_referenced_locally
  let dia = $state(diaInicial >= hoy ? diaInicial : hoy)

  let estaciones = $state<Estacion[]>([])
  let destinos = $state<Estacion[]>([])
  let cargandoDestinos = $state(false)
  const gruposOrigen = $derived(porDepartamento(estaciones, lengua.t('buscador.otros'), lengua.idioma))
  const gruposDestino = $derived(porDepartamento(destinos, lengua.t('buscador.otros'), lengua.idioma))

  let salidas = $state<Salida[]>([])
  let buscando = $state(false)
  let error = $state('')
  let elegida = $state<Salida | null>(null)
  let detalle = $state<SalidaPublico | null>(null)
  let errorCroquis = $state('')

  onMount(async () => {
    estaciones = await api.estaciones().catch(() => [])
  })

  async function cargarDestinos(o: number | null) {
    if (!o) return void (destinos = [])
    cargandoDestinos = true
    destinos = await api.destinos(o).catch(() => [])
    cargandoDestinos = false
  }
  // svelte-ignore state_referenced_locally
  void cargarDestinos(origen)

  async function cambioOrigen(o: number) {
    await cargarDestinos(o)
    // El destino solo se conserva si sigue siendo posible desde el origen nuevo.
    if (destino && !destinos.some((d) => d.id === destino)) destino = null
  }

  // Ruta y día → salidas que todavía se venden en línea.
  $effect(() => {
    const [o, d, f] = [origen, destino, dia]
    let vigente = true
    elegida = null
    salidas = []
    error = ''
    if (!o || !d) return
    buscando = true
    api
      .salidas(o, d, f)
      .then((lista) => {
        if (vigente) salidas = lista.filter((s) => new Date(s.cierre).getTime() > Date.now())
      })
      .catch((e) => {
        if (vigente) error = lengua.error(e).titulo
      })
      .finally(() => {
        if (vigente) buscando = false
      })
    return () => {
      vigente = false
    }
  })

  // La salida abierta: su croquis en vivo, con una suscripción por salida.
  $effect(() => {
    const s = elegida
    detalle = null
    errorCroquis = ''
    if (!s) return
    let vigente = true
    let desuscribir: (() => void) | null = null
    let pendiente: ReturnType<typeof setTimeout> | null = null
    const cargar = () =>
      api
        .salida(s.id, s.trayecto, null)
        .then((d) => {
          if (vigente) detalle = d
        })
        .catch((e) => {
          if (vigente) errorCroquis = lengua.error(e).titulo
        })
    void cargar().then(() => {
      if (!vigente || !detalle) return
      desuscribir = suscribir(detalle.topico, () => {
        if (pendiente) clearTimeout(pendiente)
        pendiente = setTimeout(() => void cargar(), 250)
      })
    })
    return () => {
      vigente = false
      desuscribir?.()
      if (pendiente) clearTimeout(pendiente)
    }
  })

  const precios = $derived(new Map((detalle?.precios ?? []).map((p) => [p.clase, p.precio.centavos])))
  /** Si la salida tiene alguna clase del precio pedido (sin `precio`, todas sirven). */
  const conPrecio = (s: Salida) => precio == null || s.clases.some((c) => c.precio.centavos === precio)
  const elegibles = $derived(new Set([...precios].filter(([, c]) => precio == null || c === precio).map(([clase]) => clase)))
  const estado = $derived.by(() => {
    const s = elegida
    const ocupacion = [
      ...(detalle?.ocupacion ?? []),
      // Lo que ya eligió en esta modificación se ve ocupado.
      ...(detalle?.croquis ?? [])
        .filter((e): e is AsientoCroquis => e.tipo === 'asiento' && e.id != null && !!s && tomados.has(`${s.id}-${e.id}`))
        .map((e) => ({ asiento: e.id as number, estado: 'reservado' as const })),
    ]
    return estadoEnMapa(ocupacion, new Set(), elegibles)
  })

  function tocar(a: AsientoCroquis) {
    const s = elegida
    const d = detalle
    const centavos = precios.get(a.clase)
    if (!s || !d || a.id == null || centavos == null || !elegibles.has(a.clase) || tomados.has(`${s.id}-${a.id}`)) return
    alElegir({
      salida: s.id,
      trayecto: s.trayecto,
      asiento: a.id,
      numero: a.numero,
      clase: a.clase,
      centavos,
      hora: s.salida ?? s.salidaInicio,
      origen: d.trayecto.origen,
      destino: d.trayecto.destino,
    })
  }

  function tituloPlanta(planta: number, plantas: number) {
    return plantas > 1 ? lengua.t(planta === 1 ? 'croquis.plantaBaja' : 'croquis.plantaAlta') : lengua.t('croquis.plantaUnica')
  }
</script>

<div class="flex flex-col gap-4">
  <div class="grid gap-3 sm:grid-cols-2">
    <SelectorEstacion
      bind:valor={origen}
      grupos={gruposOrigen}
      etiqueta={lengua.t('buscador.origen')}
      marcador={lengua.t('buscador.origenPlaceholder')}
      cargando={!estaciones.length}
      alElegir={cambioOrigen}
    />
    <SelectorEstacion
      bind:valor={destino}
      grupos={gruposDestino}
      etiqueta={lengua.t('buscador.destino')}
      marcador={lengua.t('buscador.destinoPlaceholder')}
      vacio={lengua.t('buscador.sinDestinos')}
      cargando={cargandoDestinos}
      deshabilitado={!origen}
    />
  </div>

  <TiraFechas {dia} minimo={hoy} etiqueta={lengua.t('modificar.fecha')} alElegir={(d) => (dia = d)} />

  {#if error}
    <p class="aviso aviso-error">{error}</p>
  {:else if buscando}
    <div class="h-24 animate-pulse rounded-2xl bg-cielo" role="status" aria-label={lengua.t('comun.cargando')}></div>
  {:else if origen && destino && !salidas.length}
    <p class="rounded-2xl bg-cielo p-4 text-sm text-grava">{lengua.t('modificar.sinSalidas')}</p>
  {/if}

  {#if salidas.length && !buscando}
    <ul class="flex flex-col gap-2" aria-label={lengua.t('modificar.elijaSalida')}>
      {#each salidas as s (s.id)}
        {@const abierta = elegida?.id === s.id}
        <li class="flex flex-col gap-2">
          <button
            type="button"
            class="salida"
            class:salida--abierta={abierta}
            class:opacity-50={!conPrecio(s)}
            disabled={s.disponibles === 0}
            aria-expanded={abierta}
            onclick={() => (elegida = abierta ? null : s)}
          >
            <span class="flex flex-col text-left">
              <span class="hora text-xl"
                >{hora(s.salida ?? s.salidaInicio, lengua.region)}{#if !s.subeEnOrigen}<span class="ml-1 font-sans text-xs font-normal text-grava"
                    >{lengua.t('salidas.aprox')}</span
                  >{/if}</span
              >
              <span class="text-xs text-grava">{[s.empresa, s.bus, s.ruta].filter(Boolean).join(', ')}</span>
            </span>
            <span class="flex flex-col items-end text-right text-sm">
              <span class="cifras font-semibold text-flota">
                {#each s.clases as c, i (c.clase)}{#if i}{' / '}{/if}{c.precio.texto}{/each}
              </span>
              <span class="text-xs" class:text-alerta={!s.disponibles} class:text-grava={s.disponibles}>{lengua.t('modificar.libres', s.disponibles)}</span>
            </span>
            <Icono nombre={abierta ? 'arriba' : 'abajo'} tam={18} class="shrink-0 text-grava" />
          </button>

          {#if abierta}
            <div class="rounded-2xl border border-flota/30 bg-papel p-3 md:p-4">
              {#if errorCroquis}
                <p class="aviso aviso-error">{errorCroquis}</p>
              {:else if !detalle}
                <div class="h-72 animate-pulse rounded-xl bg-cielo" role="status" aria-label={lengua.t('comun.cargando')}></div>
              {:else}
                <div class="flex flex-col gap-3">
                  {#if precio != null && !elegibles.size}
                    <p class="aviso aviso-atencion">{lengua.t('agendar.sinMismoPrecio', { precio: quetzales(precio, lengua.region) })}</p>
                  {:else}
                    <p class="text-sm font-medium">{lengua.t('modificar.elijaAsiento')}</p>
                  {/if}
                  <div class="overflow-x-auto">
                    <Asientos croquis={detalle.croquis} {estado} alTocar={tocar} {tituloPlanta} />
                  </div>
                  <p class="text-xs text-grava">
                    {#each detalle.precios as p, i (p.clase)}{#if i}{', '}{/if}{lengua.t('modificar.clase', { clase: p.clase })}: {p.precio.texto}{/each}
                  </p>
                </div>
              {/if}
            </div>
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .salida {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    border-radius: 1rem;
    border: 1px solid var(--color-linea);
    background: var(--color-papel);
    padding: 0.75rem 1rem;
    transition: border-color 0.15s;
  }
  .salida:hover:not(:disabled) {
    border-color: color-mix(in oklch, var(--color-flota) 50%, transparent);
  }
  .salida--abierta {
    border-color: var(--color-flota);
    box-shadow: 0 0 0 3px color-mix(in oklch, var(--color-flota) 15%, transparent);
  }
  .salida:disabled {
    cursor: not-allowed;
    opacity: 0.5;
  }
</style>
