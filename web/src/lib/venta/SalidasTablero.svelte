<script lang="ts">
  /**
   * El tablero de salidas, como el de un andén: la hora donde sube el
   * pasajero en grande, su viaje y lo que cuesta. Una fila es un botón: abre
   * el croquis. Sin tarifa para ese viaje no se vende (quien puede, la crea).
   */
  import { diasEntre, dosPlantas, hora, horaViaje, libresPorClase } from '#lib/dominio/venta/modelo.ts'
  import type { Importe, ParadaViaje, SalidaResumen } from '#lib/dominio/venta/types.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    salidas,
    cargando,
    salidaId,
    puedeCrearTarifa = false,
    onelegir,
    oncreartarifa,
  }: {
    salidas: SalidaResumen[]
    cargando: boolean
    salidaId: number | null
    puedeCrearTarifa?: boolean
    onelegir: (id: number) => void
    oncreartarifa?: (s: SalidaResumen) => void
  } = $props()

  const ZONA = 'America/Guatemala'
  const diaDe = (iso: string) => new Intl.DateTimeFormat('en-CA', { timeZone: ZONA }).format(new Date(iso))
  const nombreDia = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: ZONA }).format(new Date(iso))

  /** Por día (con un rango puede haber varios). */
  const dias = $derived.by(() => {
    const grupos: { dia: string; nombre: string; salidas: SalidaResumen[] }[] = []
    for (const s of salidas) {
      const d = diaDe(s.salida)
      const ultimo = grupos.at(-1)
      if (ultimo?.dia === d) ultimo.salidas.push(s)
      else grupos.push({ dia: d, nombre: nombreDia(s.salida), salidas: [s] })
    }
    return grupos
  })

  const punta = (r: SalidaResumen, cual: 'sube' | 'baja'): ParadaViaje =>
    r.viaje?.[cual] ?? (cual === 'sube' ? { ...r.ruta.origen, hora: r.salida, aprox: false } : { ...r.ruta.destino, hora: null, aprox: false })

  /** La hora en grande: la de la parada donde sube, sin «a. m.» (va aparte). */
  function horaGrande(r: SalidaResumen) {
    const iso = punta(r, 'sube').hora ?? r.salida
    const partes = new Intl.DateTimeFormat('es-GT', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: ZONA }).formatToParts(new Date(iso))
    const hm = partes.filter((p) => p.type === 'hour' || p.type === 'minute' || (p.type === 'literal' && p.value === ':')).map((p) => p.value).join('')
    const mer = partes.find((p) => p.type === 'dayPeriod')?.value ?? ''
    return { hm, mer: mer.replace(/\s/g, '').replace(/\./g, '').toLowerCase() === 'am' ? 'a. m.' : 'p. m.' }
  }

  function llegada(r: SalidaResumen) {
    const b = punta(r, 'baja')
    if (!b.hora) return null
    const dias = diasEntre(punta(r, 'sube').hora ?? r.salida, b.hora)
    return `${horaViaje(b)}${dias > 0 ? ` (+${dias})` : ''}`
  }

  /** Sube en otra parada que el origen del bus: de dónde viene y a qué hora salió. */
  const subeEnRuta = (r: SalidaResumen) => !!r.viaje && r.viaje.sube.id !== r.ruta.origen.id

  const titulo = (s: string) => s.toLocaleLowerCase('es').replace(/(^|[\s-])(\p{L})/gu, (_, sep: string, c: string) => sep + c.toLocaleUpperCase('es'))
  const precioCorto = (p: Importe | null) => (p ? p.texto.replace(/[.,]00$/, '') : '—')
  const conTarifa = (r: SalidaResumen) => !!r.precios?.length
  const vendible = (r: SalidaResumen) => ['programada', 'abordando'].includes(r.estado) && !!r.bus && !r.ventaPausada
  const tarifable = (r: SalidaResumen) => puedeCrearTarifa && r.viaje?.trayecto != null

  function aviso(r: SalidaResumen): { texto: string; tono: 'ambar' | 'rojo' | 'gris' } | null {
    if (r.ventaPausada) return { texto: 'Venta pausada', tono: 'rojo' }
    if (!r.bus) return { texto: 'Sin bus', tono: 'gris' }
    if (r.estado === 'abordando') return { texto: 'Abordando', tono: 'ambar' }
    if (r.estado === 'iniciada') return { texto: 'En ruta', tono: 'gris' }
    if (r.estado === 'finalizada') return { texto: 'Finalizada', tono: 'gris' }
    return null
  }
</script>

<div class="flex flex-col" aria-busy={cargando}>
  {#if cargando && !salidas.length}
    {#each [0, 1, 2, 3] as i (i)}
      <div class="flex h-[4.5rem] items-center gap-4 border-b border-linea px-4">
        <div class="h-8 w-20 animate-pulse rounded bg-realce"></div>
        <div class="h-4 flex-1 animate-pulse rounded bg-realce"></div>
      </div>
    {/each}
  {:else if !salidas.length}
    <div class="flex flex-col items-center gap-2 px-4 py-12 text-center text-tinta-2">
      <Icono nombre="no-transfer-outline" tam={32} class="text-tinta-3" />
      <p>No hay salidas para ese día con estos filtros.</p>
      <p class="text-sm text-tinta-3">Prueba otro día, o quita «Baja en».</p>
    </div>
  {:else}
    {#each dias as d (d.dia)}
      {#if dias.length > 1}
        <h3 class="sticky top-0 z-[1] border-b border-linea bg-anden/95 px-4 py-1.5 text-sm font-semibold capitalize text-tinta-2 backdrop-blur">{d.nombre}</h3>
      {/if}
      <ul class="divide-y divide-linea" class:opacity-60={cargando}>
        {#each d.salidas as r (r.id)}
          {@const h = horaGrande(r)}
          {@const elegida = r.id === salidaId}
          {@const a = aviso(r)}
          {@const lleg = llegada(r)}
          {@const libres = libresPorClase(r.plazas)}
          <li class="relative">
            <button
              type="button"
              class="fila group grid w-full grid-cols-[5.25rem_minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 text-left transition-colors
                {elegida ? 'bg-jade-suave' : 'hover:bg-realce/70'}
                {vendible(r) ? '' : 'text-tinta-2'}"
              aria-current={elegida ? 'true' : undefined}
              disabled={!conTarifa(r)}
              onclick={() => onelegir(r.id)}>
              <span class="flex flex-col items-start leading-none">
                <span class="letrero text-[2rem] font-semibold {elegida ? 'text-jade' : ''}">{h.hm}</span>
                <span class="mt-0.5 text-xs text-tinta-3">{punta(r, 'sube').aprox ? '≈ ' : ''}{h.mer}</span>
              </span>
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="flex min-w-0 items-baseline gap-1.5 font-semibold">
                  <span class="truncate">{punta(r, 'sube').nombre ?? '—'}</span>
                  <Icono nombre="arrow-right-alt" tam={16} class="translate-y-0.5 text-tinta-3" />
                  <span class="truncate">{punta(r, 'baja').nombre ?? '—'}</span>
                  {#if lleg}<span class="shrink-0 text-sm font-normal text-tinta-3">llega {lleg}</span>{/if}
                </span>
                <span class="flex min-w-0 flex-wrap items-center gap-x-2 text-sm text-tinta-2">
                  {#if r.empresa}<span class="truncate">{titulo(r.empresa.nombre)}</span>{/if}
                  {#if r.bus}<span class="text-tinta-3">Bus {r.bus.codigo}{r.bus.gama ? `, ${r.bus.gama}` : ''}</span>{/if}
                  {#if subeEnRuta(r)}<span class="text-tinta-3">viene de {r.ruta.origen.nombre} ({hora(r.salida)})</span>{/if}
                  {#if a}
                    <span class="rounded-sm px-1.5 py-px text-xs font-semibold {a.tono === 'ambar' ? 'bg-ambar-suave text-ambar' : a.tono === 'rojo' ? 'bg-rojo-suave text-rojo' : 'bg-realce text-tinta-2'}">{a.texto}</span>
                  {/if}
                </span>
              </span>
              <span class="flex flex-col items-end gap-0.5 text-right">
                {#if conTarifa(r)}
                  {#each r.precios ?? [] as p, i (p.clase)}
                    <span class="flex items-baseline gap-2 whitespace-nowrap {i ? 'text-sm' : ''}">
                      {#if (r.precios?.length ?? 0) > 1 || dosPlantas(r.plazas)}<span class="text-xs font-semibold text-tinta-3">{p.clase}</span>{/if}
                      <span class="font-semibold">{precioCorto(p.precio)}</span>
                      {#if libres[p.clase] != null}
                        <span class="w-14 text-sm {libres[p.clase] === 0 ? 'text-rojo' : (libres[p.clase] ?? 0) <= 5 ? 'text-ambar' : 'text-tinta-3'}">
                          {libres[p.clase] === 0 ? 'lleno' : `${libres[p.clase]} libres`}
                        </span>
                      {/if}
                    </span>
                  {/each}
                {:else}
                  <span class="text-sm text-tinta-3">Sin tarifa</span>
                {/if}
              </span>
              {#if elegida}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
            </button>
            {#if !conTarifa(r) && tarifable(r)}
              <button type="button" class="absolute right-4 bottom-2 text-sm font-medium text-jade underline-offset-2 hover:underline" onclick={() => oncreartarifa?.(r)}>Crear tarifa</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/each}
  {/if}
</div>

<style>
  .fila:disabled {
    cursor: default;
  }
</style>
