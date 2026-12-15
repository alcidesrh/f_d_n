<script lang="ts">
  /**
   * Inicio de la app de agencias: el día, «ida y vuelta» y la ruta arriba, y
   * debajo las salidas que cumplen. Tocar una abre su croquis. La primera vez,
   * sin rutas elegidas, lleva a elegirlas.
   */
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import ListaSalidas from '#lib/agencia/app/ListaSalidas.svelte'
  import { ventaAgencia as v } from '#lib/agencia/app/venta.svelte.ts'
  import { diaISO } from '#lib/dominio/venta/modelo.ts'
  import type { SalidaResumen } from '#lib/dominio/venta/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  /** Los próximos siete días como fichas; más allá, el campo de fecha. */
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() + i)
    const etiqueta = i === 0 ? 'Hoy' : i === 1 ? 'Mañana' : new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric' }).format(d)
    return { iso: diaISO(d), etiqueta }
  })
  const hoy = dias[0]!.iso
  const otroDia = $derived(!dias.some((d) => d.iso === v.fecha))

  let listo = $state(false)

  function elegirDia(iso: string) {
    if (!iso || iso < hoy || iso === v.fecha) return
    v.fecha = iso
    void v.cargarSalidas()
  }

  function elegir(s: SalidaResumen) {
    void v.elegirSalida('ida', s)
    void goto('/agencia/asientos?tramo=ida')
  }

  onMount(async () => {
    // Una venta ya terminada no se arrastra a la siguiente.
    if (v.resultado && !v.resultado.error) v.nuevaVenta()
    try {
      if (!v.rutas) await v.cargarRutas()
    } catch {
      v.error = 'No se pudieron cargar las rutas de la agencia.'
    }
    if (v.primeraVez) {
      await goto('/agencia/rutas', { replaceState: true })
      return
    }
    listo = true
    v.asegurarFecha()
    await v.cargarSalidas()
  })
</script>

<div class="flex flex-col gap-4">
  <div class="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]" role="group" aria-label="Día">
    {#each dias as d (d.iso)}
      <button type="button" class="h-9 shrink-0 rounded-full border px-3.5 text-sm first-letter:uppercase {v.fecha === d.iso ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 bg-papel hover:bg-realce'}" aria-pressed={v.fecha === d.iso} onclick={() => elegirDia(d.iso)}>{d.etiqueta}</button>
    {/each}
    <label class="relative shrink-0">
      <span class="sr-only">Otro día</span>
      <input type="date" min={hoy} class="{control} h-9 w-[9.5rem] rounded-full text-sm {otroDia ? 'border-tinta' : ''}" value={otroDia ? v.fecha : ''} onchange={(e) => elegirDia(e.currentTarget.value)} />
    </label>
  </div>

  <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3">
    <label>
      <span class="sr-only">Ruta</span>
      <select class={seleccion} value={v.rutaId ?? ''} onchange={(e) => (v.rutaId = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
        <option value="">Todas mis rutas</option>
        {#each v.opcionesRuta as r (r.id)}<option value={r.id}>{r.nombre}</option>{/each}
      </select>
    </label>
    <Interruptor activo={v.idaYVuelta} oncambio={(a) => (v.idaYVuelta = a)}>Ida y vuelta</Interruptor>
  </div>

  {#if v.error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{v.error}</p>{/if}

  {#if listo || v.salidas.length}
    <ListaSalidas salidas={v.visibles} cargando={v.cargando} elegida={v.tramos.ida?.salida.id ?? null} onelegir={elegir} vacio={v.opcionesRuta.length ? 'Ninguna de tus rutas sale este día.' : 'No hay salidas para este día.'} />
  {:else if !v.error}
    <div class="h-64 animate-pulse rounded-lg bg-asfalto/90"></div>
  {/if}

  <a href="/agencia/rutas" class="inline-flex items-center gap-1.5 self-center rounded-md px-3 py-2 text-sm text-tinta-2 hover:bg-realce">
    <Icono nombre="tune" tam={18} />Mis rutas
  </a>
</div>
