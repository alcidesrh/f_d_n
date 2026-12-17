<script lang="ts">
  /**
   * Una ruta: nombre, km, si está activa y sus paradas en orden. Cada parada
   * lleva el lugar, los minutos y los km desde el origen, si ahí se sube o se
   * baja y, cuando una clase de bus tarda distinto, sus minutos. Se reordena
   * arrastrando o con las flechas. Los minutos que retroceden se avisan pero no
   * impiden guardar. Al guardar, las salidas próximas sin boletos toman las
   * paradas nuevas; las que tienen boletos conservan las suyas.
   * `/rutas/nueva` crea; `/rutas/:id` abre una.
   */
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { avisos as avisosDe, duracion, errores, formDe, formVacio, mover, nuevaParada, payload, type RutaForm } from '#lib/dominio/ruta/editor.ts'
  import type { OpcionesRutas, RutaDetalle } from '#lib/dominio/ruta/tipos.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { crearRuta, fetchOpcionesRutas, fetchRuta, guardarRuta } from '#lib/ruta/api.ts'
  import MapaRuta from '#lib/ruta/MapaRuta.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  const param = $derived(page.params.id ?? '')
  const esNueva = $derived(param === 'nueva')

  let form = $state<RutaForm | null>(null)
  let detalle = $state.raw<RutaDetalle | null>(null)
  let opciones = $state.raw<OpcionesRutas | null>(null)
  let error = $state('')
  let guardando = $state(false)
  let tiemposDe = $state<number | null>(null)
  let arrastrando = $state<number | null>(null)
  let sobre = $state<number | null>(null)

  const puedeEditar = $derived(!!opciones?.puedeEditar)
  const faltas = $derived(form ? errores(form) : [])
  const alertas = $derived(form ? avisosDe(form.paradas) : {})
  const lugares = $derived(new Map((opciones?.lugares ?? []).map((l) => [l.id, l])))
  /** Los activos, más los inactivos que la ruta ya usa, para no perderlos. */
  const elegibles = $derived.by(() => {
    const usados = new Set((form?.paradas ?? []).map((p) => p.enclaveId))
    return (opciones?.lugares ?? []).filter((l) => l.activo || usados.has(l.id)).map((l) => ({ valor: String(l.id), etiqueta: l.departamento ? `${l.nombre}, ${l.departamento}` : l.nombre }))
  })
  const enMapa = $derived(
    (form?.paradas ?? []).flatMap((p) => {
      const l = p.enclaveId ? lugares.get(p.enclaveId) : undefined
      return l ? [{ nombre: l.nombre, latitud: l.latitud, longitud: l.longitud, activo: l.activo }] : []
    }),
  )
  const nombreDe = (id: number | null) => (id ? (lugares.get(id)?.nombre ?? '?') : 'la parada sin lugar')

  async function cargar(p: string) {
    error = ''
    form = null
    try {
      const nueva = p === 'nueva'
      if (!nueva && !/^\d+$/.test(p)) throw new HttpError(404, null, 'No encontrado')
      const [o, r] = await Promise.all([fetchOpcionesRutas(), nueva ? Promise.resolve(null) : fetchRuta(Number(p))])
      opciones = o
      detalle = r
      form = r ? formDe(r) : formVacio()
    } catch (e) {
      error = e instanceof HttpError && e.status === 404 ? 'La ruta no existe.' : textoDeError(e) || 'No se pudo cargar la ruta.'
    }
  }
  $effect(() => {
    const p = param
    untrack(() => void cargar(p))
  })

  function moverParada(i: number, delta: number) {
    if (form) form.paradas = mover(form.paradas, i, delta)
  }

  function soltar(destino: number) {
    if (form && arrastrando !== null && arrastrando !== destino) form.paradas = mover(form.paradas, arrastrando, destino - arrastrando)
    arrastrando = sobre = null
  }

  async function guardar() {
    if (!form || faltas.length || guardando) return
    guardando = true
    try {
      const r = esNueva ? await crearRuta(payload(form)) : await guardarRuta(Number(param), payload(form))
      detalle = r
      form = formDe(r)
      avisos.exito(esNueva ? 'Ruta creada' : r.salidasFuturas ? `Ruta guardada: ${r.salidasFuturas} salidas próximas con el horario nuevo` : 'Ruta guardada')
      if (esNueva) await goto(`/rutas/${r.id}`, { replace: true })
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo guardar la ruta.')
    } finally {
      guardando = false
    }
  }

  const entero = (v: string) => (v === '' ? null : Math.max(0, Math.round(Number(v))))
  const iconoBtn = 'grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-30'
</script>

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-3">
    <Boton variante="quieto" tam="sm" icono="arrow-back" href="/rutas">Rutas</Boton>
    {#if detalle?.codigo}<span class="text-xs text-tinta-3">Código del sistema anterior: {detalle.codigo}</span>{/if}
  </div>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !form}
    <div class="h-80 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else}
    <div class="grid grid-cols-1 gap-6 @5xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div class="@container/editor flex min-w-0 flex-col gap-6">
        <section class="flex flex-col gap-3" aria-label="Datos de la ruta">
          <div class="grid grid-cols-1 gap-3 @xl/editor:grid-cols-[minmax(0,1fr)_8rem_auto] @xl/editor:items-end">
            <Campo etiqueta="Nombre" para="ruta-nombre">
              <input id="ruta-nombre" class={control} maxlength="255" disabled={!puedeEditar} placeholder="Guatemala a Santa Elena por Río Dulce" bind:value={form.nombre} />
            </Campo>
            <Campo etiqueta="Km totales" para="ruta-km">
              <input id="ruta-km" type="number" min="0" inputmode="numeric" class={control} disabled={!puedeEditar} value={form.kilometros ?? ''} oninput={(e) => form && (form.kilometros = entero(e.currentTarget.value))} />
            </Campo>
            <div class="flex h-10 items-center"><Interruptor activo={form.activo} deshabilitado={!puedeEditar} oncambio={(v) => form && (form.activo = v)}>Activa</Interruptor></div>
          </div>
          {#if detalle?.salidasFuturas}
            <p class="text-sm text-tinta-2">
              Tiene {detalle.salidasFuturas} salidas próximas.
              {detalle.salidasConBoletos ? `Al guardar, las ${detalle.salidasConBoletos} que ya tienen boletos conservan sus paradas y solo cambian sus horas; las demás toman las nuevas.` : 'Al guardar, toman las paradas nuevas.'}
            </p>
          {/if}
        </section>

        <section class="flex flex-col gap-3" aria-labelledby="ruta-paradas">
          <div class="flex flex-wrap items-baseline justify-between gap-2">
            <h2 id="ruta-paradas" class="font-semibold">Paradas <span class="font-normal text-tinta-3 tabular-nums">{form.paradas.length}</span></h2>
            <span class="text-xs text-tinta-3">Minutos y km desde el origen</span>
          </div>

          <ol class="flex flex-col gap-2">
            {#each form.paradas as p, i (p.key)}
              {@const ultima = i === form.paradas.length - 1}
              <li
                class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 gap-y-2 rounded-lg border bg-papel p-2 @2xl/editor:grid-cols-[auto_minmax(0,1fr)_6.5rem_6.5rem_auto_auto] @2xl/editor:items-center {alertas[i] ? 'border-ambar' : sobre === i ? 'border-jade' : 'border-linea'} {arrastrando === i ? 'opacity-50' : ''}"
                ondragover={(e) => {
                  if (arrastrando === null) return
                  e.preventDefault()
                  sobre = i
                }}
                ondrop={(e) => {
                  e.preventDefault()
                  soltar(i)
                }}>
                <div class="flex items-center gap-1 self-start @2xl/editor:self-center">
                  {#if puedeEditar}
                    <span
                      class="hidden cursor-grab text-tinta-3 pointer-fine:inline"
                      draggable="true"
                      role="button"
                      tabindex="-1"
                      aria-label="Arrastrar la parada {i + 1}"
                      ondragstart={(e) => {
                        arrastrando = i
                        e.dataTransfer?.setData('text/plain', String(i))
                      }}
                      ondragend={() => (arrastrando = sobre = null)}><Icono nombre="drag-indicator" /></span>
                  {/if}
                  <span class="grid size-7 place-items-center rounded-full text-xs font-semibold tabular-nums {i === 0 || ultima ? 'bg-jade text-sobre-jade' : 'bg-realce text-tinta-2'}" title={i === 0 ? 'Origen' : ultima ? 'Destino' : `Parada ${i + 1}`}>{i + 1}</span>
                </div>
                <div class="min-w-0">
                  <SelectorRelacion opciones={elegibles} valor={p.enclaveId ? String(p.enclaveId) : null} limpiable={false} deshabilitado={!puedeEditar} placeholder="Elija el lugar" onelegir={(v) => (p.enclaveId = typeof v === 'string' && v ? Number(v) : null)} />
                </div>
                <div class="col-span-2 grid grid-cols-2 gap-2 @2xl/editor:col-span-2">
                  <label class="relative">
                    <span class="sr-only">Minutos hasta la parada {i + 1}</span>
                    <input type="number" min="0" inputmode="numeric" class="{control} pr-11 tabular-nums" disabled={!puedeEditar || i === 0} placeholder={i === 0 ? 'origen' : ''} value={i === 0 ? '' : (p.minutos ?? '')} oninput={(e) => (p.minutos = entero(e.currentTarget.value))} />
                    <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-tinta-3">min</span>
                  </label>
                  <label class="relative">
                    <span class="sr-only">Km hasta la parada {i + 1}</span>
                    <input type="number" min="0" inputmode="numeric" class="{control} pr-9 tabular-nums" disabled={!puedeEditar} value={p.km ?? ''} oninput={(e) => (p.km = entero(e.currentTarget.value))} />
                    <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-tinta-3">km</span>
                  </label>
                </div>
                <div class="flex items-center gap-4 text-sm">
                  <label class="inline-flex items-center gap-1.5" title="Aquí suben pasajeros"><input type="checkbox" class="size-4 accent-jade" disabled={!puedeEditar || ultima} bind:checked={p.permiteSubir} />Sube</label>
                  <label class="inline-flex items-center gap-1.5" title="Aquí bajan pasajeros"><input type="checkbox" class="size-4 accent-jade" disabled={!puedeEditar || i === 0} bind:checked={p.permiteBajar} />Baja</label>
                </div>
                <div class="flex items-center justify-end">
                  {#if alertas[i]}<span class="text-ambar" title={alertas[i]}><Icono nombre="warning-outline" tam={19} /><span class="sr-only">{alertas[i]}</span></span>{/if}
                  <button type="button" class="{iconoBtn} relative" disabled={i === 0} title="Minutos por clase de bus" aria-label="Minutos por clase de bus de la parada {i + 1}" onclick={() => (tiemposDe = i)}>
                    <Icono nombre="timer-outline" tam={19} />
                    {#if p.tiempos.length}<span class="absolute top-0.5 right-0.5 grid size-4 place-items-center rounded-full bg-jade text-[10px] text-sobre-jade">{p.tiempos.length}</span>{/if}
                  </button>
                  {#if puedeEditar}
                    <button type="button" class={iconoBtn} disabled={i === 0} aria-label="Subir la parada {i + 1}" onclick={() => moverParada(i, -1)}><Icono nombre="arrow-upward" tam={19} /></button>
                    <button type="button" class={iconoBtn} disabled={ultima} aria-label="Bajar la parada {i + 1}" onclick={() => moverParada(i, 1)}><Icono nombre="arrow-downward" tam={19} /></button>
                    <button type="button" class="{iconoBtn} hover:text-rojo" disabled={form.paradas.length <= 2} aria-label="Quitar la parada {i + 1}" onclick={() => form?.paradas.splice(i, 1)}><Icono nombre="close" tam={19} /></button>
                  {/if}
                </div>
                {#if alertas[i]}<p class="col-span-full text-xs text-ambar">{alertas[i]}</p>{/if}
              </li>
            {/each}
          </ol>

          {#if puedeEditar}<Boton tam="sm" icono="add" class="self-start" onclick={() => form?.paradas.push(nuevaParada())}>Agregar parada</Boton>{/if}
        </section>

        {#if puedeEditar}
          <div class="flex flex-col gap-3 border-t border-linea pt-4">
            {#if faltas.length}
              <ul class="flex flex-col gap-1 text-sm text-tinta-2">
                {#each faltas as f (f)}<li class="flex gap-2"><Icono nombre="info-outline" tam={18} class="mt-0.5 text-tinta-3" />{f}</li>{/each}
              </ul>
            {/if}
            <div class="flex flex-wrap justify-end gap-2">
              <Boton variante="quieto" href="/rutas">Cancelar</Boton>
              <Boton variante="principal" icono="check" ocupado={guardando} disabled={faltas.length > 0} onclick={guardar}>{esNueva ? 'Crear ruta' : 'Guardar cambios'}</Boton>
            </div>
          </div>
        {/if}
      </div>

      <section class="flex min-w-0 flex-col gap-2 @5xl:sticky @5xl:top-20 @5xl:self-start" aria-label="Mapa de la ruta">
        <MapaRuta paradas={enMapa} lugares={opciones?.lugares ?? []} />
        <p class="text-sm text-tinta-2">Hasta el destino: <span class="font-medium text-tinta">{duracion(form.paradas[form.paradas.length - 1]?.minutos ?? null)}</span></p>
      </section>
    </div>
  {/if}
</div>

{#if tiemposDe !== null && form?.paradas[tiemposDe]}
  {@const p = form.paradas[tiemposDe]}
  <Dialogo titulo="Minutos por clase de bus" descripcion="Si una clase tarda distinto de {p.minutos ?? '—'} min desde el origen hasta {nombreDe(p.enclaveId)}." ancho="sm" bind:abierto={() => true, (x) => !x && (tiemposDe = null)}>
    <div class="flex flex-col gap-2">
      {#each p.tiempos as t, j (j)}
        <div class="flex items-center gap-2">
          <select class="{seleccion} min-w-0 flex-1" disabled={!puedeEditar} aria-label="Clase de bus" value={t.claseId || ''} onchange={(e) => (t.claseId = Number(e.currentTarget.value))}>
            <option value="" disabled>Elija la clase</option>
            {#each opciones?.clases ?? [] as c (c.id)}<option value={c.id}>{c.nombre}</option>{/each}
          </select>
          <label class="relative w-28">
            <span class="sr-only">Minutos</span>
            <input type="number" min="0" class="{control} pr-11 tabular-nums" disabled={!puedeEditar} value={t.minutos} oninput={(e) => (t.minutos = entero(e.currentTarget.value) ?? 0)} />
            <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-tinta-3">min</span>
          </label>
          {#if puedeEditar}<button type="button" class="{iconoBtn} hover:text-rojo" aria-label="Quitar esta clase" onclick={() => p.tiempos.splice(j, 1)}><Icono nombre="close" tam={19} /></button>{/if}
        </div>
      {:else}
        <p class="text-sm text-tinta-3">Todas las clases tardan lo mismo.</p>
      {/each}
      {#if puedeEditar}<Boton tam="sm" icono="add" class="self-start" onclick={() => p.tiempos.push({ claseId: 0, minutos: p.minutos ?? 0 })}>Agregar clase</Boton>{/if}
    </div>
    {#snippet pie()}<Boton variante="principal" onclick={() => (tiemposDe = null)}>Listo</Boton>{/snippet}
  </Dialogo>
{/if}
