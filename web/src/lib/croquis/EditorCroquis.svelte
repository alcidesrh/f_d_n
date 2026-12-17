<script lang="ts">
  /**
   * Editor del croquis de un bus. Cuatro piezas (chofer, puerta, asiento A y
   * asiento B) que se arrastran a una celda; con un toque, la pieza queda
   * elegida y cada toque en una celda vacía pone otra. Arrastrar lo que ya
   * está lo mueve (sobre otro, se intercambian) y soltarlo fuera del bus lo
   * quita, salvo los asientos con boletos vendidos. Con el teclado: las
   * flechas mueven lo elegido, Supr lo quita, Esc suelta la pieza y Ctrl Z
   * y Ctrl Shift Z deshacen y rehacen.
   */
  import { DropdownMenu } from 'bits-ui'
  import { untrack } from 'svelte'
  import { celda as claveDe, esAsiento, FILAS_MAX, NUMERO_MAX, PLANTAS_MAX, resumen, siguienteNumero, tieneErrores, validar, type Problema } from '#lib/dominio/croquis/model.ts'
  import {
    aCroquis,
    actualizarAsiento,
    agregarFila,
    agregarPlanta,
    aplicarPlantilla,
    buscar,
    colocar,
    columnaPasilloMarco,
    compactarNumeracion,
    crearEstado,
    elementoEn,
    eliminarFila,
    insertarFila,
    mover,
    numerarPorPosicion,
    plantasEditor,
    porCelda,
    quitar,
    quitarFila,
    quitarPlanta,
    rellenar,
    vaciar,
    type ElementoEditor,
    type EstadoEditor,
    type Pieza,
  } from '#lib/dominio/croquis/editor.ts'
  import type { AsientoCroquis, ClaseAsiento, ElementoCroquis, PlantillaCroquis, Posicion } from '#lib/dominio/croquis/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { ArrastreCeldas } from './arrastre.svelte.ts'
  import PlantillaDialogo from './PlantillaDialogo.svelte'
  import './asientos.css'

  let {
    inicial,
    busId = null,
    oncambio,
  }: {
    inicial: readonly ElementoCroquis[]
    /** El bus que se edita: no se ofrece como plantilla de sí mismo. */
    busId?: number | null
    oncambio?: (c: { croquis: ElementoCroquis[]; errores: boolean; modificado: boolean }) => void
  } = $props()

  const HISTORIAL_MAX = 80

  let estado = $state.raw<EstadoEditor>(crearEstado([]))
  let pasado = $state.raw<EstadoEditor[]>([])
  let futuro = $state.raw<EstadoEditor[]>([])
  let firma = $state('')
  let seleccion = $state<string | null>(null)
  /** Celda enfocada, con o sin elemento: para el panel y las filas. */
  let claveActiva = $state<string | null>(null)
  let pincel = $state.raw<Pieza | null>(null)
  let plantilla = $state(false)
  let pidiendoVaciar = $state(false)
  let raiz: HTMLElement | undefined = $state()

  $effect(() => {
    const i = inicial
    untrack(() => {
      estado = crearEstado(i)
      pasado = []
      futuro = []
      firma = JSON.stringify(aCroquis(estado))
      seleccion = claveActiva = null
    })
  })

  function aplicar(nuevo: EstadoEditor) {
    if (nuevo === estado) return
    pasado = [...pasado, estado].slice(-HISTORIAL_MAX)
    futuro = []
    estado = nuevo
  }
  function deshacer() {
    const anterior = pasado.at(-1)
    if (!anterior) return
    futuro = [estado, ...futuro]
    pasado = pasado.slice(0, -1)
    estado = anterior
  }
  function rehacer() {
    const s = futuro[0]
    if (!s) return
    pasado = [...pasado, estado]
    futuro = futuro.slice(1)
    estado = s
  }

  const croquis = $derived(aCroquis(estado))
  const modificado = $derived(firma !== '' && JSON.stringify(croquis) !== firma)
  const problemas = $derived<Problema[]>(validar(croquis))
  const conError = $derived(new Set(problemas.filter((p) => p.nivel === 'error').flatMap((p) => p.celdas)))
  const cuenta = $derived(resumen(estado.elementos))
  const siguiente = $derived(siguienteNumero(estado.elementos))
  const plantas = $derived(plantasEditor(estado))
  const celdas = $derived(porCelda(estado))
  const pasillo = $derived(columnaPasilloMarco(estado.columnas))

  $effect(() => {
    oncambio?.({ croquis, errores: tieneErrores(problemas), modificado })
  })

  const nombrePlanta = (p: number) => (plantas.length === 1 ? 'El bus' : p === 1 ? 'Planta baja' : 'Planta alta')
  const asientosEn = (p: number) => estado.elementos.filter((e) => e.planta === p && esAsiento(e)).length
  const hayAlgoEn = (p: number) => estado.elementos.some((e) => e.planta === p)
  /** En un bus de dos plantas, la baja es la de clase B. */
  const claseRelleno = (p: number): ClaseAsiento => (plantas.length > 1 && p === 1 ? 'B' : 'A')
  const nombreDe = (e: ElementoCroquis) => (esAsiento(e) ? `Asiento ${e.numero}${e.clase === 'B' ? ', clase B' : ''}${e.conBoletos ? ', con boletos vendidos' : ''}` : e.tipo === 'chofer' ? 'Chofer' : 'Puerta')

  // Piezas ----------------------------------------------------------------------
  const piezas = $derived<Array<{ clave: string; pieza: Pieza; titulo: string; detalle: string }>>([
    { clave: 'chofer', pieza: { tipo: 'chofer' }, titulo: 'Chofer', detalle: cuenta.chofer ? 'Ya está: se mueve' : 'Uno por bus' },
    { clave: 'puerta', pieza: { tipo: 'puerta' }, titulo: 'Puerta', detalle: `${cuenta.puertas} en el croquis` },
    { clave: 'A', pieza: { tipo: 'asiento', clase: 'A' }, titulo: 'Asiento A', detalle: `Sigue el ${siguiente}` },
    { clave: 'B', pieza: { tipo: 'asiento', clase: 'B' }, titulo: 'Asiento B', detalle: 'Reclinable' },
  ])
  const misma = (a: Pieza, b: Pieza) => a.tipo === b.tipo && (a.tipo !== 'asiento' || a.clase === (b as typeof a).clase)
  const esPincel = (p: Pieza) => !!pincel && misma(pincel, p)

  function tocarPieza(p: Pieza) {
    if (arrastre.fueArrastre()) return
    pincel = esPincel(p) ? null : p
  }

  // Selección -------------------------------------------------------------------
  const elegido = $derived(buscar(estado, seleccion))
  const activa = $derived.by<Posicion | null>(() => {
    if (elegido) return elegido
    if (!claveActiva) return null
    const [planta, fila, columna] = claveActiva.split(':').map(Number) as [number, number, number]
    const filas = estado.filas[planta]
    return filas !== undefined && fila <= filas && columna <= estado.columnas ? { planta, fila, columna } : null
  })
  const numeroRepetido = $derived(!!elegido && esAsiento(elegido) && estado.elementos.some((o) => o.uid !== elegido.uid && esAsiento(o) && o.numero === elegido.numero))

  function elegir(p: Posicion, e: ElementoEditor | null) {
    claveActiva = claveDe(p)
    seleccion = e?.uid ?? null
  }

  function tocarCelda(p: Posicion) {
    if (arrastre.fueArrastre()) return
    const e = elementoEn(estado, p)
    if (!e && pincel) {
      const r = colocar(estado, pincel, p)
      aplicar(r.estado)
      claveActiva = claveDe(p)
      seleccion = r.uid
      return
    }
    if (e && seleccion === e.uid) {
      seleccion = claveActiva = null
      return
    }
    elegir(p, e)
  }

  const cambiarAsiento = (c: Partial<Pick<AsientoCroquis, 'numero' | 'clase'>>) => seleccion && aplicar(actualizarAsiento(estado, seleccion, c))

  function quitarUid(uid: string) {
    const e = buscar(estado, uid)
    if (e && esAsiento(e) && e.conBoletos) {
      avisos.aviso(`El asiento ${e.numero} tiene boletos vendidos: no se puede quitar.`)
      return
    }
    aplicar(quitar(estado, uid))
    if (seleccion === uid) seleccion = null
  }

  // Arrastre --------------------------------------------------------------------
  type Carga = { origen: 'pieza'; pieza: Pieza } | { origen: 'celda'; uid: string }
  const arrastre = new ArrastreCeldas<Carga>((carga, clave) => {
    if (!clave) {
      if (carga.origen === 'celda') quitarUid(carga.uid)
      return
    }
    const [planta, fila, columna] = clave.split(':').map(Number) as [number, number, number]
    const p = { planta, fila, columna }
    if (carga.origen === 'pieza') {
      const r = colocar(estado, carga.pieza, p)
      if (r.estado === estado) return
      aplicar(r.estado)
      seleccion = r.uid
    } else {
      aplicar(mover(estado, carga.uid, p))
      seleccion = carga.uid
    }
    claveActiva = clave
  })
  $effect(() => arrastre.terminar)

  const arrastrado = $derived(arrastre.arrastrando?.origen === 'celda' ? buscar(estado, arrastre.arrastrando.uid) : null)
  const piezaArrastrada = $derived.by<Pieza | null>(() => {
    const c = arrastre.arrastrando
    if (!c) return null
    if (c.origen === 'pieza') return c.pieza
    return arrastrado ? (esAsiento(arrastrado) ? { tipo: 'asiento', clase: arrastrado.clase } : { tipo: arrastrado.tipo }) : null
  })
  const quitandoAlSoltar = $derived(arrastre.arrastrando?.origen === 'celda' && arrastre.sobre === null)

  // Teclado ---------------------------------------------------------------------
  const DIRECCIONES: Record<string, [number, number]> = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }

  function tecla(ev: KeyboardEvent) {
    if ((ev.target as HTMLElement).closest('input, textarea, select, [role="radiogroup"], [role="menu"]')) return
    const mod = ev.ctrlKey || ev.metaKey
    const k = ev.key.toLowerCase()
    if (mod && (k === 'z' || k === 'y')) {
      ev.preventDefault()
      if (k === 'y' || ev.shiftKey) rehacer()
      else deshacer()
      return
    }
    if (ev.key === 'Escape') {
      if (!pincel && !seleccion && !claveActiva) return
      ev.stopPropagation()
      pincel = null
      seleccion = claveActiva = null
      return
    }
    if ((ev.key === 'Delete' || ev.key === 'Backspace') && seleccion) {
      ev.preventDefault()
      quitarUid(seleccion)
      return
    }
    const d = DIRECCIONES[ev.key]
    const p = activa
    if (!d || !p) return
    ev.preventDefault()
    const destino = { planta: p.planta, fila: p.fila + d[0], columna: p.columna + d[1] }
    if (destino.fila < 1 || destino.columna < 1 || destino.fila > estado.filas[p.planta]! || destino.columna > estado.columnas) return
    if (seleccion) aplicar(mover(estado, seleccion, destino))
    else elegir(destino, elementoEn(estado, destino))
    claveActiva = claveDe(destino)
    raiz?.querySelector<HTMLElement>(`[data-celda="${claveActiva}"]`)?.focus({ preventScroll: false })
  }

  // Acciones --------------------------------------------------------------------
  function usarPlantilla(p: PlantillaCroquis) {
    const r = aplicarPlantilla(estado, p.elementos)
    aplicar(r.estado)
    seleccion = claveActiva = null
    const codigos = p.buses.slice(0, 3).map((b) => b.codigo).join(', ')
    avisos.exito(`Croquis tomado de ${codigos}${p.buses.length > 3 ? ' y otros' : ''}.`)
    if (r.conBoletosPerdidos.length) avisos.aviso(`La plantilla no tiene los asientos ${r.conBoletosPerdidos.join(', ')}, que tienen boletos vendidos: así no se puede guardar.`)
  }

  const herramienta = 'inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-sm text-tinta-2 hover:bg-realce hover:text-tinta disabled:opacity-40 disabled:hover:bg-transparent'
  const mini = 'grid size-7 place-items-center rounded text-tinta-2 hover:bg-realce hover:text-tinta disabled:opacity-30 disabled:hover:bg-transparent'
</script>

{#snippet glifo(p: Pieza, numero: number)}
  {#if p.tipo === 'asiento'}
    <span class="asiento pointer-events-none size-[var(--celda)]" class:clase-b={p.clase === 'B'}><span class="letrero">{numero}</span></span>
  {:else}
    <span class="pointer-events-none grid size-[var(--celda)] place-items-center rounded-md bg-realce text-tinta-2"><Icono nombre={p.tipo === 'chofer' ? 'trip-origin' : 'door-front-outline'} tam={18} /></span>
  {/if}
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div bind:this={raiz} class="editor @container flex flex-col gap-3 outline-none" role="application" aria-label="Editor del croquis" tabindex="0" onkeydown={tecla}>
  <div class="flex flex-wrap items-center gap-1 rounded-lg border border-linea bg-papel px-1.5 py-1" role="toolbar" aria-label="Herramientas del croquis">
    <button type="button" class={herramienta} title="Deshacer (Ctrl Z)" aria-label="Deshacer" disabled={!pasado.length} onclick={deshacer}><Icono nombre="undo" tam={18} /></button>
    <button type="button" class={herramienta} title="Rehacer (Ctrl Shift Z)" aria-label="Rehacer" disabled={!futuro.length} onclick={rehacer}><Icono nombre="redo" tam={18} /></button>
    <span class="mx-1 h-5 w-px bg-linea" aria-hidden="true"></span>
    {#if plantas.length < PLANTAS_MAX}
      <button type="button" class={herramienta} title="Para un bus de dos pisos" onclick={() => aplicar(agregarPlanta(estado))}><Icono nombre="stacks" tam={18} />Planta alta</button>
    {/if}
    <DropdownMenu.Root>
      <DropdownMenu.Trigger disabled={!cuenta.asientos}>
        {#snippet child({ props })}
          <button {...props} type="button" class={herramienta}><Icono nombre="format-list-numbered" tam={18} />Numeración</button>
        {/snippet}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={4} collisionPadding={12} class="z-50 w-80 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
          <DropdownMenu.Item onSelect={() => aplicar(compactarNumeracion(estado))} class="flex cursor-default flex-col gap-0.5 rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-realce">
            <span class="font-medium">Cerrar huecos</span><span class="text-xs text-tinta-2">Del 1 en adelante, en el mismo orden de ahora.</span>
          </DropdownMenu.Item>
          <DropdownMenu.Item onSelect={() => aplicar(numerarPorPosicion(estado))} class="flex cursor-default flex-col gap-0.5 rounded-md px-3 py-2 text-sm outline-none data-highlighted:bg-realce">
            <span class="font-medium">Numerar por posición</span><span class="text-xs text-tinta-2">Planta, fila y columna, de adelante hacia atrás.</span>
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
    <button type="button" class={herramienta} onclick={() => (plantilla = true)}><Icono nombre="content-copy-outline" tam={18} />Usar el de otro bus</button>
    <button type="button" class="{herramienta} hover:text-rojo" disabled={!estado.elementos.length} onclick={() => (pidiendoVaciar = true)}><Icono nombre="ink-eraser-outline" tam={18} />Vaciar</button>
    <span class="flex-1"></span>
    {#if modificado}<Pastilla etiqueta="Croquis sin guardar" severidad="warn" />{/if}
  </div>

  <div class="grid items-start gap-4 @2xl:grid-cols-[minmax(0,1fr)_15rem] @5xl:grid-cols-[11rem_minmax(0,1fr)_16rem]">
    <div class="flex flex-wrap gap-2 @2xl:col-span-2 @5xl:sticky @5xl:top-3 @5xl:col-span-1 @5xl:flex-col" role="toolbar" aria-label="Piezas">
      {#each piezas as p (p.clave)}
        {@const activo = esPincel(p.pieza)}
        <button
          type="button"
          class="pieza flex flex-1 basis-36 touch-none items-center gap-3 rounded-lg border bg-papel p-2 text-left select-none {activo ? 'border-jade ring-1 ring-jade' : 'border-linea hover:border-linea-2'}"
          aria-pressed={activo}
          title="Arrástrala a una celda, o tócala para poner varias seguidas"
          onpointerdown={(e) => arrastre.iniciar(e, { origen: 'pieza', pieza: p.pieza })}
          onclick={() => tocarPieza(p.pieza)}>
          <span class="croquis-celda shrink-0">{@render glifo(p.pieza, siguiente)}</span>
          <span class="min-w-0">
            <span class="block text-sm font-medium">{p.titulo}</span>
            <span class="block truncate text-xs text-tinta-3">{p.detalle}</span>
          </span>
        </button>
      {/each}
    </div>

    <div class="flex flex-wrap justify-center gap-6 rounded-lg border p-4 transition-colors {quitandoAlSoltar ? 'border-rojo bg-rojo-suave' : 'border-linea bg-anden'}">
      {#each plantas as planta (planta)}
        {@const filas = estado.filas[planta] ?? 1}
        <section class="flex flex-col items-center gap-2" aria-label={nombrePlanta(planta)}>
          <header class="flex w-full items-center gap-2 text-sm">
            <span class="font-semibold">{nombrePlanta(planta)}</span>
            <span class="text-tinta-3">{asientosEn(planta)} asientos</span>
            {#if planta !== 1 && !hayAlgoEn(planta)}
              <button type="button" class="{mini} ml-auto" title="Quitar la planta (está vacía)" aria-label="Quitar la planta alta" onclick={() => aplicar(quitarPlanta(estado, planta))}><Icono nombre="close" tam={16} /></button>
            {/if}
          </header>
          <div class="bus croquis-celda">
            <div class="grid gap-[var(--hueco)]" style:grid-template-columns="repeat({estado.columnas}, var(--celda))" style:grid-template-rows="repeat({filas}, var(--celda))">
              {#each { length: filas } as _, f (f)}
                {#each { length: estado.columnas } as _, c (c)}
                  {@const pos = { planta, fila: f + 1, columna: c + 1 }}
                  {@const clave = claveDe(pos)}
                  {@const e = celdas.get(clave) ?? null}
                  <button
                    type="button"
                    data-celda={clave}
                    class="celda relative grid touch-none place-items-center rounded-md select-none"
                    class:vacia={!e}
                    class:pasillo={!e && c + 1 === pasillo}
                    class:elegida={(e && seleccion === e.uid) || (!e && claveActiva === clave)}
                    class:sobre={arrastre.sobre === clave}
                    class:mal={conError.has(clave)}
                    class:origen={e && arrastrado?.uid === e.uid}
                    aria-label="{e ? nombreDe(e) : 'Vacía'}, fila {f + 1}, columna {c + 1}"
                    onpointerdown={(ev) => e && arrastre.iniciar(ev, { origen: 'celda', uid: e.uid })}
                    onclick={() => tocarCelda(pos)}>
                    {#if e}
                      {#if esAsiento(e)}
                        <span class="asiento pointer-events-none size-full" class:clase-b={e.clase === 'B'}><span class="letrero">{e.numero}</span></span>
                        {#if e.conBoletos}<span class="absolute -top-1 -right-1 grid size-4 place-items-center rounded-full bg-asfalto text-sobre-asfalto" title="Tiene boletos vendidos"><Icono nombre="lock-outline" tam={10} /></span>{/if}
                      {:else}
                        <span class="pointer-events-none grid size-full place-items-center rounded-md bg-realce text-tinta-2" class:espejo={c + 1 <= estado.columnas / 2}><Icono nombre={e.tipo === 'chofer' ? 'trip-origin' : 'door-front-outline'} tam={18} /></span>
                      {/if}
                    {:else if pincel}
                      <span class="fantasma pointer-events-none">{@render glifo(pincel, siguiente)}</span>
                    {/if}
                  </button>
                {/each}
              {/each}
            </div>
          </div>
          <footer class="flex items-center gap-2 text-sm">
            <span class="inline-flex items-center rounded-md border border-linea bg-papel" role="group" aria-label="Filas de {nombrePlanta(planta).toLowerCase()}">
              <button type="button" class={mini} aria-label="Quitar la última fila" title="Quitar la última fila (si está vacía)" disabled={quitarFila(estado, planta) === estado} onclick={() => aplicar(quitarFila(estado, planta))}><Icono nombre="remove" tam={16} /></button>
              <span class="px-1 tabular-nums">{filas} filas</span>
              <button type="button" class={mini} aria-label="Agregar una fila" disabled={filas >= FILAS_MAX} onclick={() => aplicar(agregarFila(estado, planta))}><Icono nombre="add" tam={16} /></button>
            </span>
            <button type="button" class="rounded-md px-2 py-1 text-tinta-2 hover:bg-realce hover:text-tinta" title="Llena las celdas libres con asientos clase {claseRelleno(planta)}: dos, pasillo y dos" onclick={() => aplicar(rellenar(estado, planta, claseRelleno(planta)))}>Rellenar</button>
          </footer>
        </section>
      {/each}
    </div>

    <aside class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-4 @2xl:sticky @2xl:top-3" aria-live="polite" aria-label="La celda elegida">
      {#if activa}
        <header>
          <p class="font-semibold">{elegido ? nombreDe(elegido) : 'Celda vacía'}</p>
          <p class="text-xs text-tinta-3">{plantas.length > 1 ? `${nombrePlanta(activa.planta)}, ` : ''}fila {activa.fila}, columna {activa.columna}</p>
        </header>
        {#if elegido && esAsiento(elegido)}
          <label class="flex flex-col gap-1 text-sm">
            <span class="text-tinta-2">Número</span>
            <input type="number" class="{control} {numeroRepetido ? 'border-rojo' : ''}" min="1" max={NUMERO_MAX} value={elegido.numero} aria-invalid={numeroRepetido}
              onchange={(ev) => {
                const n = Math.trunc(Number(ev.currentTarget.value))
                if (n >= 1 && n <= NUMERO_MAX) cambiarAsiento({ numero: n })
                else ev.currentTarget.value = String(elegido.numero)
              }} />
            {#if numeroRepetido}<span class="text-xs text-rojo">Otro asiento tiene este número.</span>{/if}
          </label>
          <div class="flex flex-col gap-1 text-sm">
            <span class="text-tinta-2">Clase</span>
            <Segmentado etiqueta="Clase del asiento" opciones={[{ id: 'A', nombre: 'A' }, { id: 'B', nombre: 'B, reclinable' }]} valor={elegido.clase} onelegir={(clase) => cambiarAsiento({ clase: clase as ClaseAsiento })} />
          </div>
          {#if elegido.conBoletos}<p class="rounded-md bg-realce p-2 text-xs text-tinta-2">Tiene boletos vendidos: se puede mover o renumerar, pero no quitar.</p>{/if}
        {:else if !elegido}
          <p class="text-sm text-tinta-2">Arrastra una pieza hasta aquí, o toca una pieza y después esta celda.</p>
        {/if}
        <div class="flex flex-col items-start gap-1 border-t border-linea pt-3">
          {#if elegido}
            <Boton tam="sm" variante="peligro" icono="delete-outline" disabled={esAsiento(elegido) && !!elegido.conBoletos} onclick={() => quitarUid(elegido.uid)}>Quitar</Boton>
          {/if}
          <button type="button" class="rounded px-1 py-1 text-sm text-tinta-2 hover:text-jade disabled:opacity-40 disabled:hover:text-tinta-2" disabled={(estado.filas[activa.planta] ?? 0) >= FILAS_MAX} onclick={() => aplicar(insertarFila(estado, activa.planta, activa.fila))}>Insertar una fila antes</button>
          <button type="button" class="rounded px-1 py-1 text-sm text-tinta-2 hover:text-jade disabled:opacity-40 disabled:hover:text-tinta-2" title="Solo si la fila está vacía" disabled={eliminarFila(estado, activa.planta, activa.fila) === estado}
            onclick={() => (aplicar(eliminarFila(estado, activa.planta, activa.fila)), (claveActiva = null))}>Eliminar esta fila</button>
        </div>
      {:else}
        <p class="font-semibold">Cómo se arma</p>
        <ul class="flex flex-col gap-2 text-sm text-tinta-2">
          <li class="flex gap-2"><Icono nombre="pan-tool-outline" tam={18} class="shrink-0 text-tinta-3" />Arrastra una pieza a una celda.</li>
          <li class="flex gap-2"><Icono nombre="brush-outline" tam={18} class="shrink-0 text-tinta-3" />Toca una pieza para poner varias seguidas; Esc la suelta.</li>
          <li class="flex gap-2"><Icono nombre="swap-horiz" tam={18} class="shrink-0 text-tinta-3" />Arrastra lo que ya está para moverlo; sobre otro, se intercambian.</li>
          <li class="flex gap-2"><Icono nombre="delete-outline" tam={18} class="shrink-0 text-tinta-3" />Suéltalo fuera del bus para quitarlo.</li>
          <li class="flex gap-2"><Icono nombre="keyboard-outline" tam={18} class="shrink-0 text-tinta-3" />Las flechas mueven, Supr quita y Ctrl Z deshace.</li>
        </ul>
      {/if}
    </aside>
  </div>

  <footer class="flex flex-col gap-2 rounded-lg border border-linea bg-papel px-4 py-3 text-sm">
    <p class="flex flex-wrap gap-x-5 gap-y-1 text-tinta-2">
      <span><strong class="text-tinta tabular-nums">{cuenta.asientos}</strong> asientos</span>
      <span><strong class="text-tinta tabular-nums">{cuenta.porClase.A}</strong> de clase A</span>
      <span><strong class="text-tinta tabular-nums">{cuenta.porClase.B}</strong> de clase B</span>
      <span><strong class="text-tinta tabular-nums">{plantas.length}</strong> {plantas.length === 1 ? 'planta' : 'plantas'}</span>
      <span><strong class="text-tinta tabular-nums">{cuenta.puertas}</strong> {cuenta.puertas === 1 ? 'puerta' : 'puertas'}</span>
      <span class="inline-flex items-center gap-1 {cuenta.chofer ? '' : 'text-ambar'}"><Icono nombre={cuenta.chofer ? 'check-circle-outline' : 'radio-button-unchecked'} tam={16} />{cuenta.chofer ? 'Con chofer' : 'Falta el chofer'}</span>
    </p>
    {#if problemas.length}
      <ul class="flex flex-col gap-1">
        {#each problemas as p, i (i)}
          <li class="flex items-start gap-2 {p.nivel === 'error' ? 'text-rojo' : 'text-ambar'}"><Icono nombre={p.nivel === 'error' ? 'error-outline' : 'warning-outline'} tam={16} class="mt-0.5 shrink-0" />{p.mensaje}</li>
        {/each}
      </ul>
    {/if}
  </footer>
</div>

{#if arrastre.arrastrando && piezaArrastrada}
  <div class="croquis-celda pointer-events-none fixed top-0 left-0 z-[100] -translate-x-1/2 -translate-y-1/2 opacity-90 drop-shadow-lg" style:transform="translate({arrastre.puntero.x}px, {arrastre.puntero.y}px) translate(-50%, -50%)">
    {@render glifo(piezaArrastrada, arrastrado && esAsiento(arrastrado) ? arrastrado.numero : siguiente)}
    {#if quitandoAlSoltar}<span class="absolute -bottom-5 left-1/2 -translate-x-1/2 rounded bg-rojo px-1.5 text-xs font-medium whitespace-nowrap text-white">Quitar</span>{/if}
  </div>
{/if}

{#if plantilla}
  <PlantillaDialogo excluirBusId={busId} onelegir={usarPlantilla} oncerrar={() => (plantilla = false)} />
{/if}

{#if pidiendoVaciar}
  <Confirmar titulo="¿Vaciar el croquis?" accion="Vaciar" variante="peligro" onaceptar={() => (aplicar(vaciar(estado)), (seleccion = claveActiva = null), (pidiendoVaciar = false))} oncerrar={() => (pidiendoVaciar = false)}>
    Se quita todo menos los asientos con boletos vendidos. Puedes deshacerlo.
  </Confirmar>
{/if}

<style>
  .croquis-celda {
    --celda: 2.6rem;
    --hueco: 0.3rem;
  }
  .bus {
    padding: 1.1rem 0.7rem 0.8rem;
    border: 1.5px solid var(--linea-2);
    border-top-width: 5px;
    border-radius: 1.4rem 1.4rem 0.8rem 0.8rem;
    background: var(--papel);
  }
  .celda {
    cursor: grab;
    outline-offset: 2px;
  }
  .celda.vacia {
    cursor: pointer;
    border: 1px dashed var(--linea);
  }
  .celda.vacia:hover {
    border-color: var(--linea-2);
    background: var(--anden);
  }
  .celda.pasillo {
    border-color: transparent;
    background: repeating-linear-gradient(to bottom, var(--linea) 0 2px, transparent 2px 10px) center / 30% 100% no-repeat;
  }
  .celda.elegida {
    outline: 2px solid var(--jade);
  }
  .celda.sobre {
    outline: 2px dashed var(--jade);
    background: var(--jade-suave);
  }
  .celda.mal {
    outline: 2px solid var(--rojo);
  }
  .celda.origen {
    opacity: 0.35;
  }
  .fantasma {
    opacity: 0;
  }
  .celda.vacia:hover .fantasma,
  .celda.vacia:focus-visible .fantasma {
    opacity: 0.45;
  }
  .espejo :global(svg),
  .espejo :global(span) {
    transform: scaleX(-1);
  }
  .pieza {
    cursor: grab;
  }
  .editor:focus-visible {
    outline: 2px solid var(--jade);
    outline-offset: 4px;
    border-radius: 0.5rem;
  }
</style>
