<script lang="ts">
  /**
   * Una autorización: qué se pide y por qué regla, quién y por qué la pidió,
   * sobre qué boletos, salida o encomiendas, y en qué quedó. Las acciones las
   * decide el backend (`acciones`): aprobar o rechazar quien puede
   * resolverla, retirar quien la pidió.
   */
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { DISPENSAS, ESTADOS, queSePide, vigencia } from './reglas.ts'
  import type { Autorizacion, EstadoAutorizacion } from './tipos.ts'

  let {
    a,
    destacada = false,
    propia = false,
    onresolver,
    onretirar,
    onbitacora,
  }: {
    a: Autorizacion
    destacada?: boolean
    propia?: boolean
    onresolver: (a: Autorizacion, como: 'aprobar' | 'rechazar') => void
    onretirar: (a: Autorizacion) => void
    onbitacora: (a: Autorizacion) => void
  } = $props()

  const RIEL: Record<EstadoAutorizacion, string> = { pendiente: 'bg-ambar', aprobada: 'bg-jade', rechazada: 'bg-rojo', usada: 'bg-tinta-3', retirada: 'bg-linea-2', vencida: 'bg-linea-2' }
  const CHIP: Record<EstadoAutorizacion, string> = {
    pendiente: 'bg-ambar-suave text-ambar',
    aprobada: 'bg-jade-suave text-jade',
    rechazada: 'bg-rojo-suave text-rojo',
    usada: 'bg-realce text-tinta-2',
    retirada: 'bg-realce text-tinta-3',
    vencida: 'bg-realce text-tinta-3',
  }
  const fecha = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))
  const vence = $derived(vigencia(a))
  const lugar = $derived([a.dispensaNombre, a.empresa?.nombre, a.estacion?.nombre].filter(Boolean).join(', '))
</script>

<article id="autorizacion-{a.id}" class="relative flex flex-col gap-3 overflow-hidden rounded-lg border bg-papel py-4 pr-4 pl-5 {destacada ? 'border-jade ring-2 ring-jade/25' : 'border-linea'}">
  <span class="absolute inset-y-0 left-0 w-1 {RIEL[a.estado]}" aria-hidden="true"></span>

  <header class="flex flex-wrap items-start gap-x-3 gap-y-2">
    <Icono nombre={DISPENSAS[a.dispensa]?.icono ?? 'verified-user-outline'} tam={22} class="mt-0.5 text-tinta-2" />
    <div class="min-w-0 flex-1">
      <h3 class="font-semibold">{queSePide(a)} <span class="font-normal text-tinta-3 tabular-nums">N.º {a.id}</span></h3>
      <p class="text-sm text-tinta-2">{lugar}</p>
    </div>
    <div class="flex flex-col items-end gap-1">
      <span class="rounded px-2 py-0.5 text-xs font-medium {CHIP[a.estado]}">{ESTADOS[a.estado].etiqueta}</span>
      {#if vence}<span class="text-xs text-tinta-3">{vence}</span>{/if}
    </div>
  </header>

  <blockquote class="rounded-md bg-anden px-3 py-2">
    <p class="text-xs text-tinta-3">{a.solicitante.nombre}, {fecha(a.creadaEn)}</p>
    <p class="mt-0.5 text-sm">{a.motivo}</p>
  </blockquote>

  {#if a.detalle.boletos?.length}
    <ul class="flex flex-col gap-1.5 text-sm">
      {#each a.detalle.boletos as b (b.id)}
        <li class="flex flex-wrap gap-x-2">
          <a href="/boletos?id={b.id}" class="font-medium tabular-nums hover:text-jade">Boleto {b.id}</a>
          <span>asiento {b.asiento}, {b.trayecto}</span>
          <span class="text-tinta-3">{b.ruta}{b.fecha ? `, ${fecha(b.fecha)}` : ''}, salida {b.salida}</span>
          {#if b.pasajero}<span class="text-tinta-3">{b.pasajero}</span>{/if}
        </li>
      {/each}
    </ul>
  {:else if a.detalle.encomiendas?.length}
    <ul class="flex flex-col gap-1.5 text-sm">
      {#each a.detalle.encomiendas as e (e.id)}
        <li class="flex flex-wrap gap-x-2">
          <span class="font-medium tabular-nums">Encomienda {e.codigo}</span>
          <span>{e.origen} a {e.destino}, {e.estado}</span>
          {#if e.salida}<span class="text-tinta-3">salida {e.salida}{e.fecha ? `, ${fecha(e.fecha)}` : ''}</span>{/if}
        </li>
      {/each}
    </ul>
  {:else if a.detalle.salida}
    {@const s = a.detalle.salida}
    <p class="text-sm">
      <a href="/salidas?ver={s.id}" class="font-medium tabular-nums hover:text-jade">Salida {s.id}</a>, {s.ruta}{s.fecha ? `, ${fecha(s.fecha)}` : ''}{s.bus ? `, bus ${s.bus}` : ''}
    </p>
  {/if}

  {#if a.resueltaPor}
    <p class="text-sm">
      <span class="text-tinta-3">{a.estado === 'rechazada' ? 'Rechazó' : 'Aprobó'} {a.resueltaPor.nombre}{a.resueltaEn ? `, ${fecha(a.resueltaEn)}` : ''}:</span>
      {a.respuesta ?? 'sin nota'}
    </p>
  {/if}
  {#if a.usadaEn}
    <p class="text-xs text-tinta-3">Usada el {fecha(a.usadaEn)}.</p>
  {:else if a.estado === 'aprobada' && propia}
    <p class="rounded-md bg-jade-suave px-3 py-2 text-sm text-jade">Ya puede repetir la operación: la autorización sirve una sola vez.</p>
  {/if}

  <footer class="flex flex-wrap items-center justify-end gap-2">
    <Boton tam="sm" variante="quieto" icono="history" class="mr-auto" onclick={() => onbitacora(a)}>Bitácora</Boton>
    {#if a.acciones.retirar}<Boton tam="sm" onclick={() => onretirar(a)}>Retirar</Boton>{/if}
    {#if a.acciones.aprobar}
      <Boton tam="sm" variante="peligro" onclick={() => onresolver(a, 'rechazar')}>Rechazar</Boton>
      <Boton tam="sm" variante="principal" icono="check" onclick={() => onresolver(a, 'aprobar')}>Aprobar</Boton>
    {/if}
  </footer>
</article>
