<script lang="ts">
  /**
   * Encomiendas especiales: los tipos con precio fijo por unidad (sobre,
   * llanta, bicicleta…). Se crean, se editan (nombre, precio, si se envían
   * por cobrar) y se desactivan; uno inactivo ya no se ofrece al registrar,
   * pero las encomiendas que lo usaron no cambian.
   */
  import type { EspecialAdmin } from '#lib/dominio/encomienda/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { crearEspecial, editarEspecial, fetchEspeciales } from '#lib/encomienda/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { errorVenta } from '#lib/venta/api.ts'

  interface Formulario {
    id: number | null
    nombre: string
    descripcion: string
    precio: number | null
    permitePorCobrar: boolean
    activo: boolean
    legado: boolean
  }

  let especiales = $state.raw<EspecialAdmin[]>([])
  let busqueda = $state('')
  let verInactivos = $state(false)
  let cargando = $state(true)
  let guardando = $state(false)
  let intentado = $state(false)
  let error = $state('')
  let form = $state<Formulario | null>(null)

  const inactivos = $derived(especiales.filter((e) => !e.activo).length)
  const visibles = $derived.by(() => {
    const q = busqueda.trim().toLowerCase()
    return especiales
      .filter((e) => (verInactivos || e.activo) && (!q || `${e.nombre} ${e.descripcion ?? ''}`.toLowerCase().includes(q)))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  })

  $effect(() => {
    fetchEspeciales().then(
      (r) => ((especiales = r), (cargando = false)),
      (x) => ((error = errorVenta(x)?.error ?? 'No se pudieron cargar los especiales.'), (cargando = false)),
    )
  })

  function abrir(e: EspecialAdmin | null) {
    intentado = false
    form = e
      ? { id: e.id, nombre: e.nombre, descripcion: e.descripcion ?? '', precio: e.precio.centavos / 100, permitePorCobrar: e.permitePorCobrar, activo: e.activo, legado: e.legado }
      : { id: null, nombre: '', descripcion: '', precio: null, permitePorCobrar: true, activo: true, legado: false }
  }

  async function guardar(x: SubmitEvent) {
    x.preventDefault()
    const f = form
    if (!f) return
    intentado = true
    if (!f.nombre.trim() || f.precio === null || f.precio < 0) return
    guardando = true
    try {
      const pedido = { nombre: f.nombre.trim(), descripcion: f.descripcion.trim() || null, precio: f.precio, permitePorCobrar: f.permitePorCobrar, activo: f.activo }
      const guardado = f.id ? await editarEspecial(f.id, pedido) : await crearEspecial(pedido)
      especiales = f.id ? especiales.map((e) => (e.id === guardado.id ? guardado : e)) : [...especiales, guardado]
      avisos.exito(f.id ? `${guardado.nombre} guardado.` : `${guardado.nombre} creado.`)
      form = null
    } catch (e) {
      avisos.error(errorVenta(e)?.error ?? 'No se pudo guardar el especial.')
    } finally {
      guardando = false
    }
  }
</script>

<svelte:head><title>Encomiendas especiales · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 class="letrero text-3xl font-bold">Encomiendas especiales</h1>
      <p class="max-w-prose text-sm text-tinta-2">Lo que se cobra por unidad y no por peso. Un especial inactivo deja de ofrecerse al registrar; lo ya registrado no cambia.</p>
    </div>
    <Boton variante="principal" icono="add" onclick={() => abrir(null)}>Nuevo especial</Boton>
  </header>

  <div class="flex flex-wrap items-center gap-x-5 gap-y-3">
    <label class="relative w-full @xl:max-w-sm">
      <span class="sr-only">Buscar especial</span>
      <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
      <input class="{control} pl-9" placeholder="Nombre o descripción" bind:value={busqueda} />
    </label>
    {#if inactivos}<Interruptor activo={verInactivos} oncambio={(v) => (verInactivos = v)}>Ver los inactivos ({inactivos})</Interruptor>{/if}
  </div>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  <div class="overflow-hidden rounded-lg border border-linea bg-papel">
    {#if cargando}
      <div class="flex flex-col gap-2 p-3">{#each { length: 5 } as _, i (i)}<div class="h-12 animate-pulse rounded bg-realce"></div>{/each}</div>
    {:else if !visibles.length}
      <p class="py-12 text-center text-sm text-tinta-2">{especiales.length ? 'Ningún especial coincide.' : 'Todavía no hay especiales. Crea el primero.'}</p>
    {:else}
      <ul>
        {#each visibles as e (e.id)}
          <li class="border-b border-linea last:border-b-0">
            <button type="button" class="grid w-full grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-3 text-left hover:bg-realce {e.activo ? '' : 'text-tinta-3'}" aria-label="Editar {e.nombre}" onclick={() => abrir(e)}>
              <span class="min-w-0">
                <span class="block truncate font-medium">{e.nombre}{#if !e.activo}<span class="font-normal">, inactivo</span>{/if}</span>
                <span class="block truncate text-xs text-tinta-3">{e.descripcion ?? ''}{e.descripcion ? '. ' : ''}{e.permitePorCobrar ? 'Se puede enviar por cobrar.' : 'Solo pagado al enviar.'}</span>
              </span>
              <span class="letrero text-xl font-bold tabular-nums">{e.precio.texto}</span>
              <Icono nombre="edit-outline" tam={18} class="text-tinta-3" />
            </button>
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</div>

{#if form}
  <Dialogo titulo={form.id ? `Editar ${form.nombre || 'especial'}` : 'Nuevo especial'} ancho="sm" bind:abierto={() => true, (v) => !v && !guardando && (form = null)}>
    <form id="form-especial" class="flex flex-col gap-4" onsubmit={guardar}>
      <Campo etiqueta="Nombre" para="es-nombre" error={intentado && !form.nombre.trim() ? 'Escribe el nombre.' : null}>
        <!-- svelte-ignore a11y_autofocus -->
        <input id="es-nombre" class={control} maxlength="100" autofocus aria-invalid={intentado && !form.nombre.trim()} bind:value={form.nombre} />
      </Campo>
      <Campo etiqueta="Descripción (opcional)" para="es-descripcion">
        <input id="es-descripcion" class={control} maxlength="255" bind:value={form.descripcion} />
      </Campo>
      <Campo etiqueta="Precio por unidad" para="es-precio" error={intentado && (form.precio === null || form.precio < 0) ? 'Escribe el precio en quetzales.' : null}>
        <span class="relative">
          <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3">Q</span>
          <input id="es-precio" type="number" inputmode="decimal" min="0" max="100000" step="0.01" class="{control} pl-8 tabular-nums" aria-invalid={intentado && (form.precio === null || form.precio < 0)} bind:value={form.precio} />
        </span>
      </Campo>
      <div class="flex flex-col gap-2.5">
        <Interruptor activo={form.permitePorCobrar} oncambio={(v) => form && (form.permitePorCobrar = v)}>Se puede enviar por cobrar</Interruptor>
        <Interruptor activo={form.activo} oncambio={(v) => form && (form.activo = v)}>Se ofrece al registrar</Interruptor>
      </div>
      {#if form.legado && form.id}<p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Viene del sistema anterior. Cambiar el precio no altera las encomiendas ya registradas.</p>{/if}
    </form>
    {#snippet pie()}
      <Boton variante="quieto" disabled={guardando} onclick={() => (form = null)}>Cancelar</Boton>
      <Boton variante="principal" type="submit" form="form-especial" ocupado={guardando}>{form?.id ? 'Guardar' : 'Crear el especial'}</Boton>
    {/snippet}
  </Dialogo>
{/if}
