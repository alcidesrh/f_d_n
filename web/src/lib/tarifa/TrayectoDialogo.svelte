<script lang="ts">
  /**
   * Las tarifas de un trayecto, desde su número en el mapa. Casillas por
   * empresa (las comparte con los números del mapa), cada fila editable en
   * línea (cada campo se guarda al cambiarlo), su detalle y borrar; «Nueva
   * tarifa» abre el alta con el origen y el destino fijos. Tras cada cambio
   * avisa (`oncambio`) y la página vuelve a leer las tarifas. Sin permiso de
   * edición, la lista es solo de lectura.
   */
  import { onMount, untrack } from 'svelte'
  import { SvelteMap, SvelteSet } from 'svelte/reactivity'
  import { textoDeError } from '#lib/api/http.ts'
  import { CLASES_ASIENTO, cambioDeTarifa, horaDe, type CampoTarifa } from '#lib/dominio/tarifa/edicion.ts'
  import { tarifasDeEmpresas, type EmpresaMapa, type TarifaMapa, type TrayectoMapa } from '#lib/dominio/tarifa/mapa.ts'
  import { opcionesDe } from '#lib/entidades/api.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { borrarTarifa, cambiarTarifa, type OpcionCatalogo } from './api.ts'
  import NuevaTarifa from './NuevaTarifa.svelte'

  let { trayecto, empresas, desmarcadas = $bindable(), oncerrar, oncambio }: {
    trayecto: TrayectoMapa
    empresas: EmpresaMapa[]
    /** Ids de las empresas desmarcadas (vacío = todas marcadas). */
    desmarcadas: number[]
    oncerrar: () => void
    oncambio: () => void
  } = $props()

  const puedeEditar = $derived(acceso.puedeRecurso('BoletoTarifa', 'editar'))
  const puedeEliminar = $derived(acceso.puedeRecurso('BoletoTarifa', 'eliminar'))
  const sinEmpresa = $derived(acceso.enTodasLasEmpresas('tarifa.editar'))

  const visibles = $derived(tarifasDeEmpresas(trayecto.tarifas, empresas, desmarcadas))
  const resumen = $derived.by(() => {
    const n = visibles.length
    const texto = `${n} ${n === 1 ? 'tarifa' : 'tarifas'}`
    return n === trayecto.tarifas.length ? texto : `${texto} de ${trayecto.tarifas.length}`
  })

  function marcar(id: number, marcada: boolean) {
    const resto = desmarcadas.filter((x) => x !== id)
    desmarcadas = marcada ? resto : [...resto, id]
  }

  // Catálogos de las listas (clase de bus y bus) ------------------------------
  let busClases = $state<OpcionCatalogo[]>([])
  let buses = $state<OpcionCatalogo[]>([])
  const aCatalogo = (o: { valor: string; etiqueta: string }) => ({ id: Number(o.valor.split('/').pop()), etiqueta: o.etiqueta })
  onMount(() => {
    Promise.all([opcionesDe('BusClase'), opcionesDe('Bus')])
      .then(([c, b]) => {
        busClases = c.map(aCatalogo)
        buses = b.map(aCatalogo)
      })
      .catch((e) => avisos.error(textoDeError(e)))
  })

  /** Lo que ya tiene alguna tarifa sigue como opción aunque no esté en el catálogo (otra empresa, inactivo). */
  function conLasDeTarifas(opciones: OpcionCatalogo[], deTarifa: (t: TarifaMapa) => [number | null, string | null]): OpcionCatalogo[] {
    const ids = new Set(opciones.map((o) => o.id))
    const faltan: OpcionCatalogo[] = []
    for (const t of trayecto.tarifas) {
      const [id, etiqueta] = deTarifa(t)
      if (id === null || ids.has(id)) continue
      ids.add(id)
      faltan.push({ id, etiqueta: etiqueta ?? `#${id}` })
    }
    return faltan.length ? [...opciones, ...faltan] : opciones
  }
  const opcionesBusClase = $derived(conLasDeTarifas(busClases, (t) => [t.busClaseId, t.busClase]))
  const opcionesBus = $derived(conLasDeTarifas(buses, (t) => [t.busId, t.bus]))

  // Edición en línea -----------------------------------------------------------
  /** Lo elegido mientras se guarda y llegan las tarifas de nuevo: el control no vuelve al valor anterior. */
  const elegidos = new SvelteMap<string, unknown>()
  const guardando = new SvelteSet<number>()

  // Llegaron las tarifas de nuevo: lo elegido ya está en ellas, salvo lo de una fila que aún se guarda.
  $effect(() => {
    void trayecto
    untrack(() => {
      for (const clave of [...elegidos.keys()]) if (!guardando.has(Number(clave.split(':')[0]))) elegidos.delete(clave)
    })
  })

  const valor = (t: TarifaMapa, campo: CampoTarifa) => {
    const clave = `${t.id}:${campo}`
    return elegidos.has(clave) ? elegidos.get(clave) : t[campo]
  }
  const comoTarifa = (campo: CampoTarifa, v: unknown) => (campo === 'horaDesde' || campo === 'horaHasta' ? horaDe(v) : (v ?? null))
  const texto = (v: unknown) => (v === null || v === undefined ? '' : String(v))

  async function guardar(t: TarifaMapa, campo: CampoTarifa, nuevo: unknown) {
    if (comoTarifa(campo, nuevo) === comoTarifa(campo, valor(t, campo))) return
    const cambio = cambioDeTarifa(campo, nuevo)
    if (!cambio) return void avisos.error(campo === 'precio' ? 'Escribe un precio válido (cero o más).' : 'Ese valor no es válido.')
    const clave = `${t.id}:${campo}`
    elegidos.set(clave, comoTarifa(campo, nuevo))
    guardando.add(t.id)
    try {
      await cambiarTarifa(t.id, cambio)
      avisos.exito('Cambio guardado')
      oncambio()
    } catch (e) {
      elegidos.delete(clave)
      avisos.error(textoDeError(e))
    } finally {
      guardando.delete(t.id)
    }
  }
  const aId = (v: string) => (v === '' ? null : Number(v))

  // Detalle, borrar y alta -----------------------------------------------------
  const abiertas = new SvelteSet<number>()
  let porBorrar = $state<TarifaMapa | null>(null)
  let borrando = $state(false)
  let alta = $state(false)

  async function borrar() {
    const t = porBorrar
    if (!t) return
    borrando = true
    guardando.add(t.id)
    try {
      await borrarTarifa(t.id)
      avisos.exito('Tarifa borrada')
      porBorrar = null
      oncambio()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      borrando = false
      guardando.delete(t.id)
    }
  }
</script>

<Dialogo titulo="{trayecto.origen} → {trayecto.destino}" descripcion={resumen} ancho="xl" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="@container/tarifas flex flex-col gap-4">
    <div class="flex flex-wrap items-center justify-between gap-3">
      {#if empresas.length > 1}
        <fieldset class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
          <legend class="sr-only">Empresas</legend>
          {#each empresas as e (e.id)}
            <label class="inline-flex items-center gap-2">
              <input type="checkbox" class="size-4 accent-jade" checked={!desmarcadas.includes(e.id)} onchange={(ev) => marcar(e.id, ev.currentTarget.checked)} />{e.nombre}
            </label>
          {/each}
        </fieldset>
      {/if}
      {#if puedeEditar && !alta}
        <Boton class="ml-auto" icono="add" tam="sm" onclick={() => (alta = true)}>Nueva tarifa</Boton>
      {/if}
    </div>

    {#if alta}
      <NuevaTarifa {trayecto} {empresas} {sinEmpresa} busClases={opcionesBusClase} buses={opcionesBus} oncancelar={() => (alta = false)} oncreada={() => ((alta = false), oncambio())} />
    {/if}

    {#if visibles.length === 0}
      <p class="rounded-lg border border-dashed border-linea-2 p-6 text-center text-sm text-tinta-2">
        {trayecto.tarifas.length ? 'Ninguna tarifa de las empresas marcadas.' : puedeEditar ? 'Este trayecto no tiene tarifas. Agrega la primera con «Nueva tarifa».' : 'Este trayecto no tiene tarifas.'}
      </p>
    {:else}
      <div class="hidden grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_6.5rem_6.5rem_7.5rem_5rem] gap-2 px-3 text-xs font-medium text-tinta-3 @3xl/tarifas:grid" aria-hidden="true">
        <span>Asiento</span><span>Clase de bus</span><span>Bus</span><span>Desde</span><span>Hasta</span><span class="text-right">Precio</span><span></span>
      </div>
      <ul class="flex flex-col gap-2">
        {#each visibles as t (t.id)}
          {@const ocupada = guardando.has(t.id)}
          <li class="rounded-lg border border-linea bg-papel transition-opacity {ocupada ? 'opacity-60' : ''}">
            <div class="grid grid-cols-2 items-end gap-2 p-3 @3xl/tarifas:grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_6.5rem_6.5rem_7.5rem_5rem] @3xl/tarifas:items-center">
              {#if puedeEditar}
                <label class="flex flex-col gap-1 text-xs text-tinta-3"><span class="@3xl/tarifas:sr-only">Clase de asiento</span>
                  <select class={seleccion} value={texto(valor(t, 'clase'))} disabled={ocupada} onchange={(e) => guardar(t, 'clase', e.currentTarget.value)}>
                    {#each CLASES_ASIENTO as c (c.value)}<option value={c.value}>{c.label}</option>{/each}
                  </select>
                </label>
                <label class="flex flex-col gap-1 text-xs text-tinta-3"><span class="@3xl/tarifas:sr-only">Clase de bus</span>
                  <select class={seleccion} value={texto(valor(t, 'busClaseId'))} disabled={ocupada} onchange={(e) => guardar(t, 'busClaseId', aId(e.currentTarget.value))}>
                    <option value="">Cualquiera</option>
                    {#each opcionesBusClase as c (c.id)}<option value={String(c.id)}>{c.etiqueta}</option>{/each}
                  </select>
                </label>
                <label class="flex flex-col gap-1 text-xs text-tinta-3"><span class="@3xl/tarifas:sr-only">Bus</span>
                  <select class={seleccion} value={texto(valor(t, 'busId'))} disabled={ocupada} onchange={(e) => guardar(t, 'busId', aId(e.currentTarget.value))}>
                    <option value="">Cualquiera</option>
                    {#each opcionesBus as b (b.id)}<option value={String(b.id)}>{b.etiqueta}</option>{/each}
                  </select>
                </label>
                <label class="flex flex-col gap-1 text-xs text-tinta-3"><span class="@3xl/tarifas:sr-only">Desde</span>
                  <input type="time" class="{control} tabular-nums" value={texto(valor(t, 'horaDesde'))} disabled={ocupada} onchange={(e) => guardar(t, 'horaDesde', e.currentTarget.value)} />
                </label>
                <label class="flex flex-col gap-1 text-xs text-tinta-3"><span class="@3xl/tarifas:sr-only">Hasta</span>
                  <input type="time" class="{control} tabular-nums" value={texto(valor(t, 'horaHasta'))} disabled={ocupada} onchange={(e) => guardar(t, 'horaHasta', e.currentTarget.value)} />
                </label>
                <label class="flex flex-col gap-1 text-xs text-tinta-3"><span class="@3xl/tarifas:sr-only">Precio (Q)</span>
                  <input type="number" inputmode="decimal" min="0" max="100000" step="0.01" class="{control} text-right tabular-nums" value={texto(valor(t, 'precio'))} disabled={ocupada}
                    onchange={(e) => guardar(t, 'precio', e.currentTarget.value === '' ? null : e.currentTarget.valueAsNumber)}
                    onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
                </label>
              {:else}
                <p class="text-sm"><span class="text-tinta-3 @3xl/tarifas:sr-only">Asiento </span>{t.clase}</p>
                <p class="truncate text-sm"><span class="text-tinta-3 @3xl/tarifas:sr-only">Clase de bus </span>{t.busClase ?? 'Cualquiera'}</p>
                <p class="truncate text-sm"><span class="text-tinta-3 @3xl/tarifas:sr-only">Bus </span>{t.bus ?? 'Cualquiera'}</p>
                <p class="text-sm tabular-nums"><span class="text-tinta-3 @3xl/tarifas:sr-only">Desde </span>{t.horaDesde ?? '…'}</p>
                <p class="text-sm tabular-nums"><span class="text-tinta-3 @3xl/tarifas:sr-only">Hasta </span>{t.horaHasta ?? '…'}</p>
                <p class="text-right text-sm font-medium tabular-nums">{t.importe ?? '—'}</p>
              {/if}
              <div class="col-span-2 flex justify-end gap-1 @3xl/tarifas:col-span-1">
                <Boton variante="quieto" tam="sm" icono={abiertas.has(t.id) ? 'expand-less' : 'expand-more'} aria-expanded={abiertas.has(t.id)} aria-label={abiertas.has(t.id) ? 'Ocultar el detalle' : 'Ver el detalle'} title="Detalle"
                  onclick={() => (abiertas.has(t.id) ? abiertas.delete(t.id) : abiertas.add(t.id))} />
                {#if puedeEliminar}
                  <Boton variante="quieto" tam="sm" icono="delete-outline" class="text-rojo" aria-label="Borrar la tarifa" title="Borrar" disabled={ocupada} onclick={() => (porBorrar = t)} />
                {/if}
              </div>
            </div>
            {#if abiertas.has(t.id)}
              <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 border-t border-linea px-3 py-2 text-sm">
                <dt class="text-tinta-3">Empresa</dt><dd>{t.empresa ?? 'Todas las empresas'}</dd>
                <dt class="text-tinta-3">Nombre</dt><dd>{t.nombre ?? '—'}</dd>
                <dt class="text-tinta-3">Vigente desde</dt><dd class="tabular-nums">{t.vigenteDesde}</dd>
                <dt class="text-tinta-3">Registró</dt><dd>{t.usuario ?? '—'}</dd>
              </dl>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</Dialogo>

{#if porBorrar}
  <Confirmar titulo="Borrar la tarifa" accion="Borrar" variante="peligro" ocupado={borrando} onaceptar={borrar} oncerrar={() => (porBorrar = null)}>
    <p>Se borra la tarifa de asiento {porBorrar.clase} de {porBorrar.importe ?? '—'} ({porBorrar.empresa ?? 'todas las empresas'}). No se puede deshacer.</p>
  </Confirmar>
{/if}
