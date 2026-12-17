<script lang="ts">
  /**
   * Encomiendas por salida: en una estación y un día, el tablero de las
   * salidas que pasan por ahí. Elegida una, dos listas: lo que espera en
   * bodega y esa salida puede llevar (se marca y se embarca) y lo que lleva
   * a bordo (lo que baja aquí ya va marcado para desembarcar).
   *
   * El lector (QR de la guía, código de barras o el código escrito + Enter)
   * marca o desmarca la encomienda en la lista donde esté.
   */
  import { tick, untrack } from 'svelte'
  import { abrirPdf } from '#lib/api/pdf.ts'
  import { codigoAId } from '#lib/dominio/encomienda/reglas.ts'
  import type { ContextoEncomienda, Fallida, ProcesoSalida, SalidaEstacion } from '#lib/dominio/encomienda/types.ts'
  import { diaISO, hora } from '#lib/dominio/venta/modelo.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { desembarcarEncomiendas, embarcarEncomiendas, fetchContextoEncomienda, fetchManifiestoEncomiendaPdf, fetchProcesoSalida, fetchSalidasEstacion } from '#lib/encomienda/api.ts'
  import ListaProceso from '#lib/encomienda/ListaProceso.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'
  import { errorVenta } from '#lib/venta/api.ts'

  let contexto = $state.raw<ContextoEncomienda | null>(null)
  let estacion = $state<number | null>(null)
  let dia = $state(diaISO(new Date()))
  let salidas = $state.raw<SalidaEstacion[]>([])
  let salidaId = $state<number | null>(null)
  let proceso = $state.raw<ProcesoSalida | null>(null)
  let marcadas = $state<number[]>([])
  let cargandoSalidas = $state(false)
  let cargandoProceso = $state(false)
  let enviando = $state<'embarcar' | 'desembarcar' | null>(null)
  let error = $state('')
  let fallidas = $state.raw<Fallida[]>([])
  let codigo = $state('')
  let lectura = $state<{ ok: boolean; texto: string } | null>(null)
  let lector = $state<HTMLInputElement | null>(null)

  const estacionId = $derived(contexto?.estacion?.id ?? estacion)
  const nombreEstacion = $derived(contexto?.estacion?.nombre ?? contexto?.estaciones.find((e) => e.id === estacion)?.nombre ?? null)
  /** La oficina elige la estación y va en la consulta; con estación propia, el backend usa la del usuario. */
  const estacionConsulta = $derived(contexto?.estacion ? null : estacion)
  const propio = $derived(acceso.estacionTrabajo?.departamento ?? null)

  const salida = $derived(salidas.find((s) => s.id === salidaId) ?? null)
  const bodega = $derived([...(proceso?.enBodega ?? [])].sort((a, b) => Number(b.llegaADestino) - Number(a.llegaADestino) || a.id - b.id))
  const bordo = $derived([...(proceso?.aBordo ?? [])].sort((a, b) => Number(b.bajaAqui) - Number(a.bajaAqui) || a.id - b.id))
  const marcadasBodega = $derived(marcadas.filter((id) => bodega.some((e) => e.id === id)))
  const marcadasBordo = $derived(marcadas.filter((id) => bordo.some((e) => e.id === id)))

  $effect(() => {
    fetchContextoEncomienda().then(
      (c) => (contexto = c),
      (x) => (error = errorVenta(x)?.error ?? 'No se pudo cargar la estación.'),
    )
  })

  // Las salidas del día en la estación; cambiar cualquiera de los dos suelta la elegida.
  let pedido = 0
  $effect(() => {
    const est = estacionId
    const consulta = estacionConsulta
    const d = dia
    if (!contexto) return
    const n = ++pedido
    untrack(() => {
      salidaId = null
      proceso = null
      marcadas = []
      salidas = []
    })
    if (!est) return
    cargandoSalidas = true
    error = ''
    fetchSalidasEstacion(d, consulta).then(
      (r) => n === pedido && ((salidas = r), (cargandoSalidas = false)),
      (x) => n === pedido && ((error = errorVenta(x)?.error ?? 'No se pudieron cargar las salidas.'), (cargandoSalidas = false)),
    )
  })

  function mover(dias: number) {
    const d = new Date(`${dia}T12:00:00`)
    d.setDate(d.getDate() + dias)
    dia = diaISO(d)
  }

  async function elegir(id: number) {
    salidaId = id
    marcadas = []
    proceso = null
    lectura = null
    await cargarProceso()
    // Lo que baja aquí ya va marcado para desembarcar.
    marcadas = (proceso as ProcesoSalida | null)?.aBordo.filter((e) => e.bajaAqui).map((e) => e.id) ?? []
    await tick()
    lector?.focus()
  }

  async function cargarProceso(silencioso = false) {
    const id = salidaId
    if (!id) return
    cargandoProceso = true
    try {
      const p = await fetchProcesoSalida(id, estacionConsulta, silencioso)
      if (salidaId !== id) return
      proceso = p
      const vivas = new Set([...p.enBodega, ...p.aBordo].map((e) => e.id))
      marcadas = marcadas.filter((x) => vivas.has(x))
    } catch (x) {
      error = errorVenta(x)?.error ?? 'No se pudo cargar la salida.'
    } finally {
      cargandoProceso = false
    }
  }

  /** Los contadores del tablero, sin soltar la salida elegida. */
  async function refrescarConteos() {
    try {
      salidas = await fetchSalidasEstacion(dia, estacionConsulta)
    } catch {
      // Se ven viejos hasta la próxima carga.
    }
  }

  function escanear() {
    const id = codigoAId(codigo)
    codigo = ''
    if (!id || !proceso) {
      lectura = { ok: false, texto: 'Ese código no es válido.' }
      return
    }
    const fila = [...proceso.enBodega, ...proceso.aBordo].find((e) => e.id === id)
    if (!fila) {
      lectura = { ok: false, texto: `La ${String(id).padStart(8, '0')} no está en esta bodega ni en esta salida.` }
      return
    }
    const ya = marcadas.includes(id)
    marcadas = ya ? marcadas.filter((x) => x !== id) : [...marcadas, id]
    lectura = { ok: true, texto: `${fila.codigo} ${ya ? 'desmarcada' : 'marcada'}, va a ${fila.destino.nombre}.` }
  }

  const contar = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  async function embarcar() {
    if (!salidaId) return
    enviando = 'embarcar'
    try {
      const r = await embarcarEncomiendas(marcadasBodega, salidaId)
      if (r.embarcadas.length) avisos.exito(`${contar(r.embarcadas.length, 'encomienda embarcada', 'encomiendas embarcadas')}.`)
      fallidas = r.fallidas
      marcadas = marcadas.filter((id) => !r.embarcadas.includes(id))
      await Promise.all([cargarProceso(true), refrescarConteos()])
    } catch (x) {
      avisos.error(errorVenta(x)?.error ?? 'No se pudo embarcar.')
    } finally {
      enviando = null
    }
  }

  async function desembarcar() {
    enviando = 'desembarcar'
    try {
      const r = await desembarcarEncomiendas(marcadasBordo, estacionConsulta)
      if (r.desembarcadas.length) avisos.exito(`${contar(r.desembarcadas.length, 'encomienda desembarcada', 'encomiendas desembarcadas')}.`)
      fallidas = r.fallidas
      marcadas = marcadas.filter((id) => !r.desembarcadas.includes(id))
      await Promise.all([cargarProceso(true), refrescarConteos()])
    } catch (x) {
      avisos.error(errorVenta(x)?.error ?? 'No se pudo desembarcar.')
    } finally {
      enviando = null
    }
  }

  const manifiesto = () => salidaId && abrirPdf(fetchManifiestoEncomiendaPdf(salidaId), 'No se pudo generar el manifiesto.')
</script>

<svelte:head><title>Encomiendas por salida · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-[100rem] flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="letrero text-3xl font-bold">Encomiendas por salida</h1>
      <p class="text-sm text-tinta-2">Sube lo que espera en bodega y baja lo que llega, salida por salida.</p>
    </div>
    <div class="flex flex-wrap items-end gap-3">
      {#if contexto && !contexto.estacion}
        <label class="flex min-w-56 flex-col gap-1.5">
          <span class="text-sm font-medium text-tinta-2">Estación</span>
          <EstacionSelect valor={estacion} estaciones={contexto.estaciones} {propio} vacio="Elige la estación" oncambio={(id) => (estacion = id)} />
        </label>
      {/if}
      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2" id="es-dia">Día</span>
        <div class="flex items-center gap-1">
          <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Día anterior" onclick={() => mover(-1)}><Icono nombre="chevron-left" /></button>
          <input type="date" class="{control} w-44" aria-labelledby="es-dia" value={dia} onchange={(x) => x.currentTarget.value && (dia = x.currentTarget.value)} />
          <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Día siguiente" onclick={() => mover(1)}><Icono nombre="chevron-right" /></button>
        </div>
      </div>
    </div>
  </header>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="grid grid-cols-1 items-start gap-5 @5xl:grid-cols-[22rem_minmax(0,1fr)]">
    <!-- Tablero de salidas -->
    <section class="flex flex-col overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto @5xl:sticky @5xl:top-4" aria-labelledby="es-tablero">
      <div class="px-5 pt-4 pb-3">
        <h2 id="es-tablero" class="text-lg font-semibold">{nombreEstacion ? `Pasan por ${nombreEstacion}` : 'Salidas'}</h2>
      </div>
      {#if !contexto || cargandoSalidas}
        <div class="flex flex-col gap-2 px-5 pb-5">{#each { length: 4 } as _, i (i)}<div class="h-12 animate-pulse rounded bg-white/5"></div>{/each}</div>
      {:else if !estacionId}
        <p class="px-5 pb-5 text-sm text-sobre-asfalto/70">Elige la estación para ver sus salidas.</p>
      {:else if !salidas.length}
        <p class="px-5 pb-5 text-sm text-sobre-asfalto/70">Ninguna salida pasa por aquí ese día.</p>
      {:else}
        <ul class="flex max-h-[34rem] flex-col overflow-y-auto border-t border-white/10" role="listbox" aria-label="Salidas">
          {#each salidas as s (s.id)}
            {@const on = salidaId === s.id}
            <li class="border-b border-white/10 last:border-b-0">
              <button type="button" role="option" aria-selected={on} class="grid w-full grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3 text-left transition-colors {on ? 'bg-white/10 shadow-[inset_3px_0_0_var(--color-jade-asfalto)]' : 'hover:bg-white/5'}" onclick={() => elegir(s.id)}>
                <span class="letrero text-xl font-bold tabular-nums {on ? 'text-jade-asfalto' : ''}">{hora(s.hora)}</span>
                <span class="min-w-0">
                  <span class="block truncate">{s.ruta ?? 'Sin ruta'}</span>
                  <span class="block truncate text-xs text-sobre-asfalto/60">{s.empresa?.alias ?? s.empresa?.nombre ?? ''}{s.bus ? `, bus ${s.bus}` : ''}{s.estado !== 'programada' ? `, ${s.estado}` : ''}</span>
                </span>
                <span class="flex flex-col items-end gap-0.5 text-xs tabular-nums">
                  {#if s.bajanAqui}<span class="flex items-center gap-1 text-ambar-asfalto" title="Bajan aquí"><Icono nombre="download" tam={14} />{s.bajanAqui}<span class="sr-only"> bajan aquí</span></span>{/if}
                  {#if s.porEmbarcar && s.sigue}<span class="flex items-center gap-1 text-jade-asfalto" title="Esperan en bodega para su destino"><Icono nombre="upload" tam={14} />{s.porEmbarcar}<span class="sr-only"> por subir</span></span>{/if}
                  {#if s.aBordo}<span class="flex items-center gap-1 text-sobre-asfalto/60" title="A bordo"><Icono nombre="inventory-2-outline" tam={14} />{s.aBordo}<span class="sr-only"> a bordo</span></span>{/if}
                </span>
              </button>
            </li>
          {/each}
        </ul>
      {/if}
    </section>

    <!-- La salida elegida -->
    {#if !salidaId}
      <div class="grid min-h-60 place-items-center rounded-lg border border-dashed border-linea-2 p-6 text-center text-sm text-tinta-2">
        <p>Elige una salida del tablero para subir o bajar sus encomiendas.</p>
      </div>
    {:else}
      <div class="flex min-w-0 flex-col gap-4">
        <section class="flex flex-wrap items-center gap-3 rounded-lg border border-linea bg-papel p-3" aria-label="Lector">
          <div class="min-w-0 flex-1">
            <p class="letrero text-lg font-bold">{salida ? `${hora(salida.hora)}, ${salida.ruta ?? 'sin ruta'}` : 'La salida'}</p>
            {#if proceso && !proceso.pasaPorAqui}<p class="text-sm text-ambar">Esta salida no pasa por {proceso.estacion.nombre}; aquí solo se consulta.</p>{/if}
          </div>
          <Boton variante="normal" tam="sm" icono="picture-as-pdf-outline" onclick={manifiesto}>Manifiesto</Boton>
          <form class="relative w-full" onsubmit={(x) => (x.preventDefault(), escanear())}>
            <Icono nombre="barcode-scanner" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
            <input bind:this={lector} class="{control} pl-9" placeholder="Escanea la guía o escribe el código y Enter" aria-label="Código de la encomienda" autocomplete="off" bind:value={codigo} />
          </form>
          {#if lectura}<p class="w-full text-sm {lectura.ok ? 'text-jade' : 'text-rojo'}" aria-live="polite">{lectura.texto}</p>{/if}
        </section>

        {#if !proceso}
          <div class="h-64 animate-pulse rounded-lg bg-realce"></div>
        {:else}
          <div class="grid grid-cols-1 items-start gap-4 @7xl:grid-cols-2" class:opacity-60={cargandoProceso}>
            <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3" aria-labelledby="es-bodega">
              <div class="flex items-center justify-between gap-3 px-1">
                <h2 id="es-bodega" class="font-semibold">En bodega aquí <span class="font-normal text-tinta-3 tabular-nums">{bodega.length}</span></h2>
                <Boton variante="principal" tam="sm" icono="upload" ocupado={enviando === 'embarcar'} disabled={!marcadasBodega.length || !proceso.pasaPorAqui || !!enviando} onclick={embarcar}>Embarcar {marcadasBodega.length || ''}</Boton>
              </div>
              {#if !bodega.length}
                <p class="py-6 text-center text-sm text-tinta-2">Nada en esta bodega que esta salida pueda llevar.</p>
              {:else}
                <ListaProceso filas={bodega} bind:marcadas modo="bodega" />
              {/if}
            </section>

            <section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3" aria-labelledby="es-bordo">
              <div class="flex items-center justify-between gap-3 px-1">
                <h2 id="es-bordo" class="font-semibold">A bordo <span class="font-normal text-tinta-3 tabular-nums">{bordo.length}</span></h2>
                <Boton variante="normal" tam="sm" icono="download" ocupado={enviando === 'desembarcar'} disabled={!marcadasBordo.length || !proceso.pasaPorAqui || !!enviando} onclick={desembarcar}>Desembarcar {marcadasBordo.length || ''}</Boton>
              </div>
              {#if !bordo.length}
                <p class="py-6 text-center text-sm text-tinta-2">La salida no lleva encomiendas.</p>
              {:else}
                <ListaProceso filas={bordo} bind:marcadas modo="bordo" />
              {/if}
            </section>
          </div>
        {/if}
      </div>
    {/if}
  </div>
</div>

{#if fallidas.length}
  <Dialogo titulo="Algunas no se pudieron procesar" ancho="sm" bind:abierto={() => true, (v) => !v && (fallidas = [])}>
    <ul class="flex flex-col gap-2 text-sm">
      {#each fallidas as f (f.id)}<li><b class="font-semibold tabular-nums">{f.codigo}</b>: {f.error}</li>{/each}
    </ul>
    {#snippet pie()}<Boton variante="principal" onclick={() => (fallidas = [])}>Entendido</Boton>{/snippet}
  </Dialogo>
{/if}
