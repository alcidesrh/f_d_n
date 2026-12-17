<script lang="ts">
  /**
   * Mantenimiento de flota: cada bus con su odómetro y en qué va con cada plan
   * (vencido, por vencer, sin registro o al día), primero los que más urgen.
   * El estado lo calcula el backend. Los planes y las órdenes se mantienen en
   * sus listados; «Registrar» abre la orden nueva con el bus y el plan puestos.
   * El odómetro se corrige en el formulario del bus.
   */
  import { onMount } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { conteo, detalle, ESTADO, ESTADOS, filtrar, intervalo, type EstadoMantenimiento, type RespuestaMantenimiento } from '#lib/dominio/mantenimiento/estado.ts'
  import { fetchMantenimiento } from '#lib/mantenimiento/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  /** El color de cada estado: el riel de la tarjeta, el punto del plan y la etiqueta. */
  const TONO: Record<EstadoMantenimiento, { riel: string; punto: string; etiqueta: string }> = {
    vencido: { riel: 'bg-rojo', punto: 'bg-rojo', etiqueta: 'bg-rojo-suave text-rojo' },
    por_vencer: { riel: 'bg-ambar', punto: 'bg-ambar', etiqueta: 'bg-ambar-suave text-ambar' },
    sin_registro: { riel: 'bg-linea-2', punto: 'bg-tinta-3', etiqueta: 'bg-realce text-tinta-2' },
    al_dia: { riel: 'bg-jade', punto: 'bg-jade', etiqueta: 'bg-jade-suave text-jade' },
  }

  let datos = $state.raw<RespuestaMantenimiento | null>(null)
  let cargando = $state(false)
  let error = $state('')
  let estado = $state<EstadoMantenimiento | null>(null)
  let texto = $state('')

  const planes = $derived(new Map((datos?.planes ?? []).map((p) => [p.id, p])))
  const cuenta = $derived(conteo(datos?.buses ?? []))
  const visibles = $derived(filtrar(datos?.buses ?? [], { estado, texto }))
  const conPlanes = $derived(!!datos && datos.planes.length > 0)

  const miles = (n: number) => n.toLocaleString('es-GT')
  /** `2026-06-01` → «1 jun 2026», sin pasar por la zona horaria. */
  function fecha(dia: string): string {
    const [a, m, d] = dia.split('-').map(Number)
    return new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(a ?? 0, (m ?? 1) - 1, d ?? 1))
  }

  async function cargar() {
    cargando = true
    try {
      datos = await fetchMantenimiento()
      error = ''
    } catch (e) {
      error = e instanceof HttpError && e.status === 403 ? 'No tienes permiso para ver el mantenimiento de la flota.' : textoDeError(e)
    } finally {
      cargando = false
    }
  }

  onMount(() => void cargar())
</script>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center gap-2">
    <div class="flex flex-wrap gap-2" role="group" aria-label="Filtrar por estado">
      {#each ESTADOS as e (e)}
        <button type="button" aria-pressed={estado === e} onclick={() => (estado = estado === e ? null : e)}
          class="inline-flex h-9 items-center gap-2 rounded-full border px-3 text-sm transition-colors {estado === e ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 bg-papel text-tinta hover:bg-realce'}">
          <span class="size-2 rounded-full {TONO[e].punto}" aria-hidden="true"></span>
          {ESTADO[e].etiqueta}
          <span class="tabular-nums {estado === e ? 'text-papel/75' : 'text-tinta-3'}">{cuenta[e]}</span>
        </button>
      {/each}
    </div>
    <div class="ml-auto flex items-center gap-1">
      <Boton variante="quieto" tam="sm" href="/lista/orden-mantenimiento">Órdenes</Boton>
      {#if datos?.puede.planes}<Boton variante="quieto" tam="sm" href="/lista/plan-mantenimiento">Planes</Boton>{/if}
      <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" title="Actualizar" onclick={cargar} />
    </div>
  </div>

  <label class="relative">
    <span class="sr-only">Buscar bus</span>
    <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
    <input type="search" class="{control} pl-9" placeholder="Código o matrícula del bus" autocomplete="off" bind:value={texto} />
  </label>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !datos}
    <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !conPlanes}
    <div class="rounded-lg border border-dashed border-linea-2 p-6 text-sm text-tinta-2">
      <p>Todavía no hay planes de mantenimiento.</p>
      {#if datos.puede.planes}
        <p class="mt-1">Crea el primero (por ejemplo «Cambio de aceite», cada 10,000 km) en <a href="/lista/plan-mantenimiento" class="font-medium text-jade hover:underline">Planes</a>.</p>
      {/if}
    </div>
  {:else if visibles.length === 0}
    <p class="text-sm text-tinta-2">Ningún bus con ese filtro.</p>
  {:else}
    <ul class="flex flex-col gap-2">
      {#each visibles as b (b.id)}
        <li class="relative overflow-hidden rounded-lg border border-linea bg-papel py-3 pr-4 pl-5">
          <span class="absolute inset-y-0 left-0 w-1 {TONO[b.estado].riel}" aria-hidden="true"></span>
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            <p class="min-w-0"><span class="font-semibold">{b.codigo}</span>{#if b.matricula}<span class="text-tinta-2"> {b.matricula}</span>{/if}</p>
            <span class="rounded-full px-2 py-0.5 text-xs font-medium {TONO[b.estado].etiqueta}">{ESTADO[b.estado].etiqueta}</span>
            <p class="ml-auto flex items-center gap-2 text-sm text-tinta-2 tabular-nums">
              {miles(b.odometroKm)} km
              {#if datos.puede.odometro}<a href="/form/bus/{b.id}" class="text-xs font-medium text-jade hover:underline">Corregir</a>{/if}
            </p>
          </div>
          <ul class="mt-2 flex flex-col gap-1.5">
            {#each b.planes as p (p.plan)}
              <li class="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                <span class="size-2 shrink-0 rounded-full {TONO[p.estado].punto}" aria-hidden="true"></span>
                <span class="font-medium">{planes.get(p.plan)?.nombre ?? `Plan ${p.plan}`}</span>
                <span class="text-tinta-2">
                  {detalle(p)}{#if p.ultimaFecha}, el último el {fecha(p.ultimaFecha)}{#if p.ultimoKm !== null} a los {miles(p.ultimoKm)} km{/if}{/if}
                </span>
                {#if datos.puede.registrar}
                  <a href="/form/orden-mantenimiento?bus={b.id}&plan={p.plan}" class="ml-auto text-xs font-medium text-jade hover:underline">Registrar</a>
                {/if}
              </li>
            {/each}
          </ul>
        </li>
      {/each}
    </ul>
  {/if}

  {#if conPlanes && datos}
    <p class="text-xs text-tinta-3">
      {datos.planes.map((p) => `${p.nombre}: ${intervalo(p).toLowerCase()}`).join('; ')}. Avisa cuando falta el 10 % del intervalo. El odómetro suma cada madrugada lo que el bus recorrió según su GPS.
    </p>
  {/if}
</div>
