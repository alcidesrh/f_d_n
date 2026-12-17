<script lang="ts">
  /**
   * Programar salidas (ADR-024, ADR-031): la ruta, las horas del día (cada una
   * con su distribución de asientos y un bus que la tiene) y los días (uno
   * solo, N días o hasta una fecha, cada X días). Al lado, el tablero: lo que
   * haría «Crear», pedido solo al servidor, con las que ya existen, chocan con
   * otro viaje del bus o ya pasaron. Solo se crean las nuevas; tras crear, el
   * aviso dice lo creado y lo omitido, y el formulario se limpia.
   *
   * Un esquema guardado se carga, se cambia o se borra aquí, y se puede dejar
   * en modo automático (ADR-044). `?esquema=id` lo carga al entrar.
   */
  import { page } from '$app/state'
  import { onMount } from 'svelte'
  import { busesPara, duracionConClase, sumarMinutos } from '#lib/dominio/salida/buses.ts'
  import { deDia, horaDe } from '#lib/dominio/salida/filtro.ts'
  import { ESTADO_ITEM, estadoItem, etiquetaDia, porDia, resumenPrevia, type Severidad } from '#lib/dominio/salida/plan.ts'
  import { HORIZONTE_MAX, HORIZONTE_MIN, horaValida, MAX_DIAS, MAX_INTERVALO, MAX_MOMENTOS, normalizarHora, PASO_MINUTOS, redondearHora, totalSalidas, type Repeticion } from '#lib/dominio/salida/programacion.ts'
  import type { BusOpcion, Momento } from '#lib/dominio/salida/types.ts'
  import CroquisGaleria from '#lib/salida/CroquisGaleria.svelte'
  import RutaSelect from '#lib/salida/RutaSelect.svelte'
  import { Programador } from '#lib/salida/programador.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  const REPETICIONES: { id: Repeticion; nombre: string }[] = [
    { id: 'no', nombre: 'Solo ese día' },
    { id: 'veces', nombre: 'Varios días' },
    { id: 'hasta', nombre: 'Hasta una fecha' },
  ]

  /** El tono de cada estado sobre el tablero oscuro. */
  const TONO: Record<Severidad, string> = {
    success: 'text-jade-asfalto',
    secondary: 'text-sobre-asfalto/60',
    info: 'text-sobre-asfalto',
    warn: 'text-ambar-asfalto',
    danger: 'text-rojo-asfalto',
  }

  const p = new Programador()
  p.vigilar()

  const hoy = new Date()
  const diaHoy = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`

  const diaCorto = (d: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short' }).format(deDia(d))
  const diaLargo = (d: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }).format(deDia(d))
  const diaTablero = (d: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long' }).format(deDia(d))
  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const duracion = (min: number) => (min >= 60 ? `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}` : `${min} min`)
  const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`

  // —— Esquema ——
  let horizonte = $state(90)
  let confirmarBorrar = $state(false)
  $effect(() => {
    horizonte = p.esquema?.horizonteDias ?? 90
  })

  async function borrar() {
    if (await p.borrarEsquema()) confirmarBorrar = false
  }

  // —— Horas ——
  const etiquetaBus = (b: BusOpcion) =>
    [b.codigo, b.matricula, b.empresaId ? p.empresas.get(b.empresaId) : null, b.claseId ? p.clases.get(b.claseId) : null].filter(Boolean).join(', ') +
    (b.mantenimiento === 'vencido' ? ' (mantenimiento vencido)' : '')

  /** El bus tiene un plan de mantenimiento vencido (ADR-065): se advierte, no se impide. */
  const vencido = (m: Momento) => p.busDe(m.busId)?.mantenimiento === 'vencido'

  /** «Llega a Flores a las 16:30, en Platino.» */
  function llegada(m: Momento): string | null {
    if (!m.busId || !p.ruta || !horaValida(m.hora)) return null
    const bus = p.busDe(m.busId)
    const minutos = duracionConClase(p.ruta, bus?.claseId ?? null)
    if (minutos === null) return null
    const l = sumarMinutos(normalizarHora(m.hora), minutos)
    const clase = bus?.claseId ? p.clases.get(bus.claseId) : null
    return `Llega a ${p.ruta.destino ?? 'su destino'} a las ${l.hora}${l.dias ? ` del día siguiente${l.dias > 1 ? ` (+${l.dias})` : ''}` : ''}${clase ? `, en ${clase}` : ''}.`
  }

  // —— Tablero ——
  const diasPlan = $derived(p.previa ? porDia(p.previa.items) : [])
  const etiquetaCrear = $derived.by(() => {
    if (!p.previa || p.errores.length) return 'Crear salidas'
    if (p.nuevas === 0) return p.form.guardarComo ? 'Solo guardar el esquema' : 'No hay salidas nuevas'
    return p.nuevas === 1 ? 'Crear 1 salida' : `Crear ${p.nuevas} salidas`
  })

  const numero = (v: string, min: number, max: number) => Math.min(max, Math.max(min, Math.round(Number(v) || min)))

  onMount(() => {
    void p.iniciar(Number(page.url.searchParams.get('esquema')) || null)
  })
</script>

<svelte:head><title>Programar salidas</title></svelte:head>

{#snippet titulo(n: number, texto: string, id: string)}
  <h2 {id} class="flex items-baseline gap-3 text-lg font-semibold">
    <span class="letrero w-5 text-2xl font-bold text-jade tabular-nums" aria-hidden="true">{n}</span>{texto}
  </h2>
{/snippet}

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 pt-5 pb-8 lg:px-8">
  <header>
    <h1 class="letrero text-3xl font-bold">Programar salidas</h1>
    <p class="text-sm text-tinta-2">Elige la ruta, las horas con su bus y los días. El tablero muestra lo que se va a crear.</p>
  </header>

  {#if p.sinPermiso}
    <p class="rounded-md bg-ambar-suave p-4 text-sm text-ambar">Tu usuario no puede programar salidas. Pide el permiso «salida.crear» a quien administra los usuarios.</p>
  {:else}
    <div class="grid gap-8 @5xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] @5xl:items-start">
      <div class="flex min-w-0 flex-col">
        <!-- Esquema guardado -->
        <section class="flex flex-col gap-3 rounded-lg bg-realce p-4" aria-label="Esquema guardado">
          <label class="flex flex-col gap-1.5">
            <span class="text-sm font-medium text-tinta-2">Partir de un esquema guardado</span>
            <select class={seleccion} value={p.esquemaId ?? ''} disabled={!p.esquemas.length} onchange={(e) => p.cargarEsquema(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
              <option value="">{p.esquemas.length ? 'Empezar en blanco' : 'Todavía no hay esquemas guardados'}</option>
              {#each p.esquemas as e (e.id)}
                <option value={e.id}>{e.nombre} ({e.ruta.nombre}, {plural(e.momentos.length, 'hora', 'horas')}{e.intervaloDias > 1 ? `, cada ${e.intervaloDias} días` : ''})</option>
              {/each}
            </select>
          </label>

          {#if p.esquema}
            {@const e = p.esquema}
            <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
              <p class="min-w-0 flex-1 text-sm text-tinta-2">
                {#if p.cambiosEsquema}Tienes cambios sin guardar en «{e.nombre}».{:else}Sin cambios. Lo cambió {e.actualizadoPor ?? 'alguien'} el {fechaHora(e.actualizadoEn)}.{/if}
                Cambiar el esquema no toca las salidas ya creadas.
              </p>
              <div class="flex gap-2">
                <Boton tam="sm" icono="save-outline" disabled={!p.cambiosEsquema || !!p.errores.length} ocupado={p.guardandoEsquema} onclick={() => p.actualizarEsquema()}>Guardar cambios</Boton>
                <Boton tam="sm" variante="quieto" icono="delete-outline" onclick={() => (confirmarBorrar = true)}>Borrar</Boton>
              </div>
            </div>

            <div class="flex flex-col gap-2 border-t border-linea-2 pt-3">
              <div class="flex flex-wrap items-center gap-x-4 gap-y-2">
                <Interruptor activo={e.automatico} deshabilitado={p.guardandoEsquema} oncambio={(v) => p.automatizarEsquema(v, horizonte)}>Mantener programado</Interruptor>
                <label class="flex items-center gap-2 text-sm">
                  <input type="number" class="{control} h-9 w-20 tabular-nums" min={HORIZONTE_MIN} max={HORIZONTE_MAX} value={horizonte} disabled={p.guardandoEsquema} onchange={(ev) => (horizonte = numero(ev.currentTarget.value, HORIZONTE_MIN, HORIZONTE_MAX))} aria-label="Días hacia adelante" />
                  días adelante
                </label>
                {#if e.automatico && horizonte !== e.horizonteDias}
                  <Boton tam="sm" variante="quieto" ocupado={p.guardandoEsquema} onclick={() => p.automatizarEsquema(true, horizonte)}>Aplicar</Boton>
                {/if}
              </div>
              {#if e.pausadoMotivo}
                <p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar" role="status">
                  En pausa desde el {fechaHora(e.pausadoEn!)}: {e.pausadoMotivo} Corrígelo y guarda el esquema para que siga.
                </p>
              {/if}
              <p class="text-sm text-tinta-3">
                {#if e.automatico}
                  Cada madrugada se crean las salidas que falten hasta {horizonte} días adelante{e.ancla ? `, contando el intervalo desde el ${diaCorto(e.ancla)}` : ''}.
                  {#if e.programadoHasta}Ya está programado hasta el {diaLargo(e.programadoHasta)}.{/if}
                  Lo que se anule o borre antes de esa fecha no se vuelve a crear, y si un bus está ocupado se avisa por el chat.
                {:else}
                  Si lo enciendes, el sistema crea solo las salidas de este esquema, sin que nadie tenga que programarlas.
                {/if}
              </p>
            </div>
          {/if}
        </section>

        <!-- 1. Ruta -->
        <section class="flex flex-col gap-3 border-b border-linea py-6" aria-labelledby="pg-ruta">
          {@render titulo(1, 'Ruta', 'pg-ruta')}
          <RutaSelect
            id="pg-ruta-select"
            valor={p.form.rutaId}
            inicial={p.ruta ?? p.esquema?.ruta ?? null}
            deshabilitado={!p.opciones}
            onelegir={(r) => {
              p.form.rutaId = r.id
              p.ruta = r
            }} />
          {#if p.ruta?.duracionMinutos}
            <p class="text-sm text-tinta-2">
              {p.ruta.origen} a {p.ruta.destino}, {plural(p.ruta.paradas, 'parada', 'paradas')}, unas {duracion(duracionConClase(p.ruta, null) ?? p.ruta.duracionMinutos)} de viaje{Object.keys(p.ruta.duracionPorClase ?? {}).length ? ' (cambia según la clase del bus)' : ''}.
              Un bus no se programa mientras está en otro viaje.
            </p>
          {:else if p.ruta}
            <p class="text-sm text-tinta-2">La ruta no tiene duración estimada, así que solo se evita el mismo bus a la misma hora.</p>
          {/if}
          {#if p.pideEmpresa}
            <label class="mt-1 flex flex-col gap-1.5">
              <span class="text-sm font-medium text-tinta-2">Empresa</span>
              <select class={seleccion} value={p.form.empresaId ?? ''} onchange={(e) => (p.form.empresaId = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
                <option value="">Todas las empresas</option>
                {#each p.opciones?.empresas ?? [] as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
              </select>
              <span class="text-sm text-tinta-3">Muestra solo sus distribuciones y buses. La salida queda de la empresa de su bus.</span>
            </label>
          {/if}
        </section>

        <!-- 2. Horas -->
        <section class="flex flex-col gap-3 border-b border-linea py-6" aria-labelledby="pg-horas">
          {@render titulo(2, 'Horas de salida', 'pg-horas')}
          <p class="text-sm text-tinta-2">
            Para cada hora, elige la distribución de asientos y luego un bus que la tenga. Si después cambias el bus por otro con la misma distribución, los boletos vendidos pasan solos al mismo asiento.
          </p>
          <ol class="flex flex-col divide-y divide-linea">
            {#each p.form.momentos as m, i (i)}
              {@const detalle = llegada(m)}
              {@const lista = busesPara(p.busesVisibles, { croquisId: m.croquisId }, m.busId)}
              <li class="momento py-3">
                <input
                  type="time"
                  class="{control} momento-hora tabular-nums"
                  step={PASO_MINUTOS * 60}
                  value={m.hora}
                  aria-label="Hora {i + 1}"
                  oninput={(e) => (m.hora = e.currentTarget.value)}
                  onchange={(e) => (m.hora = redondearHora(e.currentTarget.value))} />
                <CroquisGaleria
                  class="momento-croquis"
                  valor={m.croquisId}
                  croquis={p.croquisVisibles}
                  buses={p.busesVisibles}
                  etiqueta="Distribución de la hora {i + 1}"
                  onelegir={(id) => p.elegirCroquis(m, id)} />
                <select
                  class="{seleccion} momento-bus"
                  value={m.busId ?? ''}
                  aria-label="Bus de la hora {i + 1}"
                  onchange={(e) => p.elegirBus(m, e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
                  <option value="">{lista.length ? 'Bus…' : m.croquisId ? 'Ningún bus tiene esta distribución' : 'Sin buses'}</option>
                  {#each lista as b (b.id)}<option value={b.id}>{etiquetaBus(b)}</option>{/each}
                </select>
                <button
                  type="button"
                  class="momento-quitar grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:opacity-40 disabled:hover:bg-transparent"
                  aria-label="Quitar la hora {i + 1}"
                  disabled={p.form.momentos.length === 1}
                  onclick={() => p.quitarHora(i)}><Icono nombre="close" /></button>
                {#if detalle || vencido(m)}
                  <div class="momento-detalle flex flex-col gap-1 text-sm">
                    {#if detalle}<p class="text-tinta-2">{detalle}</p>{/if}
                    {#if vencido(m)}<p class="flex items-center gap-1.5 text-ambar" role="status"><Icono nombre="build-outline" tam={16} />Este bus tiene el mantenimiento vencido. Puedes programarlo igual.</p>{/if}
                  </div>
                {/if}
              </li>
            {/each}
          </ol>
          <div class="flex flex-wrap gap-2">
            <Boton tam="sm" icono="add" disabled={p.form.momentos.length >= MAX_MOMENTOS} onclick={() => p.agregarHora()}>Agregar hora</Boton>
            {#if p.form.momentos.length > 1}<Boton tam="sm" variante="quieto" icono="sort" onclick={() => p.ordenarHoras()}>Ordenar por hora</Boton>{/if}
          </div>
        </section>

        <!-- 3. Días -->
        <section class="flex flex-col gap-4 py-6" aria-labelledby="pg-dias">
          {@render titulo(3, 'Días', 'pg-dias')}
          <div class="flex flex-wrap items-end gap-4">
            <label class="flex flex-col gap-1.5">
              <span class="text-sm font-medium text-tinta-2">Primer día</span>
              <input type="date" class="{control} w-44" min={diaHoy} value={p.form.desde ?? ''} onchange={(e) => (p.form.desde = e.currentTarget.value || null)} />
            </label>
            <div class="flex flex-col gap-1.5">
              <span class="text-sm font-medium text-tinta-2">Repetir</span>
              <Segmentado opciones={REPETICIONES} valor={p.form.repeticion} onelegir={(r) => (p.form.repeticion = r)} etiqueta="Repetir" />
            </div>
          </div>
          {#if p.form.repeticion !== 'no'}
            <div class="flex flex-wrap items-end gap-4">
              <label class="flex flex-col gap-1.5">
                <span class="text-sm font-medium text-tinta-2">Cada cuántos días</span>
                <input type="number" class="{control} w-28 tabular-nums" min="1" max={MAX_INTERVALO} value={p.form.intervaloDias} onchange={(e) => (p.form.intervaloDias = numero(e.currentTarget.value, 1, MAX_INTERVALO))} />
              </label>
              {#if p.form.repeticion === 'veces'}
                <label class="flex flex-col gap-1.5">
                  <span class="text-sm font-medium text-tinta-2">Cuántos días</span>
                  <input type="number" class="{control} w-28 tabular-nums" min="1" max={MAX_DIAS} value={p.form.veces} onchange={(e) => (p.form.veces = numero(e.currentTarget.value, 1, MAX_DIAS))} />
                </label>
              {:else}
                <label class="flex flex-col gap-1.5">
                  <span class="text-sm font-medium text-tinta-2">Hasta, incluido</span>
                  <input type="date" class="{control} w-44" min={p.form.desde ?? diaHoy} value={p.form.hasta ?? ''} onchange={(e) => (p.form.hasta = e.currentTarget.value || null)} />
                </label>
              {/if}
            </div>
          {/if}
          {#if p.dias.length}
            <p class="text-sm text-tinta-2">
              {#if p.dias.length > 1}
                <strong class="text-tinta">{p.dias.length} días</strong>, del {diaCorto(p.dias[0]!)} al {diaCorto(p.dias[p.dias.length - 1]!)}.
              {:else}
                <strong class="text-tinta">Un día</strong>, el {diaLargo(p.dias[0]!)}.
              {/if}
              <strong class="text-tinta">{plural(totalSalidas(p.form), 'salida', 'salidas')}</strong> en total.
            </p>
          {/if}
        </section>
      </div>

      <!-- Tablero: lo que se crearía -->
      <aside class="flex min-w-0 flex-col gap-4 @5xl:sticky @5xl:top-4" aria-labelledby="pg-tablero">
        <div class="flex flex-col overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto">
          <div class="flex items-baseline justify-between gap-3 px-5 pt-4 pb-3">
            <h2 id="pg-tablero" class="text-lg font-semibold">Así quedaría</h2>
            {#if p.cargandoPrevia}<span class="text-sm text-sobre-asfalto/60" aria-live="polite">Actualizando…</span>{/if}
          </div>
          <div class="flex flex-col gap-4 px-5 pb-5" aria-live="polite">
            {#if p.errores.length}
              <ul class="flex flex-col gap-1.5 text-sm text-sobre-asfalto/75">
                {#each p.errores as e (e)}<li class="flex gap-2"><span class="mt-2 size-1 shrink-0 rounded-full bg-sobre-asfalto/50" aria-hidden="true"></span>{e}</li>{/each}
              </ul>
            {:else if p.errorPrevia}
              <p class="text-sm text-rojo-asfalto">{p.errorPrevia}</p>
            {:else if !p.previa}
              <div class="flex flex-col gap-2">{#each { length: 3 } as _, i (i)}<div class="h-8 animate-pulse rounded bg-white/5"></div>{/each}</div>
            {:else}
              <p class="flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold" class:opacity-60={p.cargandoPrevia}>
                {#each resumenPrevia(p.previa.resumen) as t (t.estado)}<span class={TONO[t.severidad]}>{t.texto}</span>{/each}
              </p>
              <div class="-mx-5 max-h-[28rem] overflow-y-auto border-t border-white/10" class:opacity-60={p.cargandoPrevia}>
                {#each diasPlan as g (g.dia)}
                  {@const aviso = etiquetaDia(g)}
                  <details class="group border-b border-white/10" open={diasPlan.length <= 3 || g.problemas > 0}>
                    <summary class="flex cursor-pointer list-none items-center gap-3 px-5 py-2.5 text-sm hover:bg-white/5">
                      <Icono nombre="chevron-right" tam={18} class="text-sobre-asfalto/50 transition-transform group-open:rotate-90" />
                      <span class="flex-1 font-medium first-letter:uppercase">{diaTablero(g.dia)}</span>
                      {#if aviso}<span class={TONO[aviso.severidad]}>{aviso.texto}</span>{/if}
                      <span class="text-sobre-asfalto/60 tabular-nums">{g.items.length}</span>
                    </summary>
                    <ul class="pb-2">
                      {#each g.items as it, j (j)}
                        {@const est = ESTADO_ITEM[estadoItem(it)]}
                        <li class="grid grid-cols-[4.5rem_minmax(0,1fr)_auto] items-baseline gap-x-3 px-5 py-1.5">
                          <span class="letrero text-xl font-bold tabular-nums">{horaDe(it.fecha)}</span>
                          <span class="truncate text-sm">Bus {it.bus}{#if it.id}<span class="text-sobre-asfalto/50"> · salida {it.id}</span>{/if}</span>
                          <span class="text-sm font-semibold {TONO[est.severidad]}">{est.etiqueta}</span>
                          {#if it.choque}
                            <span class="col-start-2 col-end-4 text-xs text-sobre-asfalto/60">
                              {it.estado === 'existe' ? 'Ya existía' : 'Choca con'}
                              {it.choque.id ? `la salida ${it.choque.id}` : 'otra hora de esta programación'}: {it.choque.ruta}, {fechaHora(it.choque.fecha)}
                            </span>
                          {/if}
                        </li>
                      {/each}
                    </ul>
                  </details>
                {/each}
              </div>
            {/if}
          </div>
        </div>

        <div class="flex flex-col gap-2">
          <label class="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" class="size-4 accent-[var(--jade)]" bind:checked={p.guardar} />
            Guardar también como esquema
          </label>
          {#if p.guardar}
            <input type="text" class={control} placeholder="Nombre, por ejemplo Xela a Guate diario" maxlength="100" bind:value={p.nombreEsquema} aria-label="Nombre del esquema" />
          {/if}
          <p class="text-sm text-tinta-3">Guarda la ruta, las horas con su bus y el intervalo. Los días se eligen cada vez que lo usas.</p>
        </div>

        <Boton tam="lg" icono="event-available" disabled={!p.puedeCrear} ocupado={p.creando} onclick={() => p.crear()}>{etiquetaCrear}</Boton>
      </aside>
    </div>
  {/if}
</div>

{#if confirmarBorrar && p.esquema}
  <Confirmar titulo="Borrar el esquema" accion="Borrar esquema" variante="peligro" ocupado={p.guardandoEsquema} onaceptar={borrar} oncerrar={() => (confirmarBorrar = false)}>
    <p>Se borra «{p.esquema.nombre}». Las salidas ya creadas con él no cambian.</p>
  </Confirmar>
{/if}

<style>
  /* Angosto: hora, distribución y quitar; el bus debajo. Ancho: todo en una línea. */
  .momento {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr) auto;
    grid-template-areas:
      'hora croquis quitar'
      'bus bus bus'
      'detalle detalle detalle';
    align-items: center;
    gap: 0.5rem;
  }
  .momento :global(.momento-hora) {
    grid-area: hora;
    width: 7.5rem;
  }
  .momento :global(.momento-croquis) {
    grid-area: croquis;
  }
  .momento :global(.momento-bus) {
    grid-area: bus;
    min-width: 0;
  }
  .momento-quitar {
    grid-area: quitar;
  }
  .momento-detalle {
    grid-area: detalle;
  }
  @container (min-width: 44rem) {
    .momento {
      grid-template-columns: auto minmax(0, 1fr) minmax(0, 1.2fr) auto;
      grid-template-areas:
        'hora croquis bus quitar'
        '. detalle detalle .';
      row-gap: 0.25rem;
    }
  }
</style>
