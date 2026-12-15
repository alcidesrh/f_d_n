<script lang="ts">
  /**
   * Una afectación: qué pasó y dónde, su prioridad, quién la reportó (o si la
   * detectó el sistema), en qué va el centinela y, resuelta, quién la resolvió
   * y cómo. Corregir y resolver los decide el backend (`puede`).
   */
  import { enQueVa, ESTADOS, PRIORIDADES } from '#lib/dominio/afectacion/reglas.ts'
  import type { Afectacion, SujetoAfectacion } from '#lib/dominio/afectacion/tipos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  let { a, ahora, destacada = false, oneditar, onresolver }: { a: Afectacion; ahora: Date; destacada?: boolean; oneditar: (a: Afectacion) => void; onresolver: (a: Afectacion) => void } = $props()

  const ICONOS: Record<SujetoAfectacion, string> = { estacion: 'location-city', bus: 'directions-bus-outline', empresa: 'domain' }
  const resuelta = $derived(a.estado === 'resuelta')
  const riel = $derived(resuelta ? 'bg-jade' : a.prioridad === 'urgente' ? 'bg-rojo' : a.prioridad === 'grave' ? 'bg-ambar' : 'bg-linea-2')
  const chipPrioridad = { urgente: 'bg-rojo-suave text-rojo', grave: 'bg-ambar-suave text-ambar', normal: 'bg-realce text-tinta-2' } as const
  const chipEstado = { creada: 'bg-realce text-tinta-2', pendiente: 'bg-ambar-suave text-ambar', resuelta: 'bg-jade-suave text-jade' } as const
  const fecha = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))
</script>

<article id="afectacion-{a.id}" class="relative flex flex-col gap-3 overflow-hidden rounded-lg border bg-papel py-4 pr-4 pl-5 {destacada ? 'border-jade ring-2 ring-jade/25' : 'border-linea'}">
  <span class="absolute inset-y-0 left-0 w-1 {riel}" aria-hidden="true"></span>

  <header class="flex flex-wrap items-start gap-x-3 gap-y-2">
    <Icono nombre={ICONOS[a.tipo.sujeto]} tam={22} class="mt-0.5 text-tinta-2" />
    <div class="min-w-0 flex-1">
      <h3 class="font-semibold">{a.tipo.nombre} <span class="font-normal text-tinta-3 tabular-nums">N.º {a.id}</span></h3>
      <p class="text-sm text-tinta-2">{a.lugar}{a.empresa && a.tipo.sujeto !== 'empresa' ? `, ${a.empresa.nombre}` : ''}</p>
    </div>
    <div class="flex flex-wrap items-center justify-end gap-1">
      {#if !resuelta}<span class="rounded px-2 py-0.5 text-xs font-medium {chipPrioridad[a.prioridad]}">{PRIORIDADES[a.prioridad].etiqueta}</span>{/if}
      <span class="rounded px-2 py-0.5 text-xs font-medium {chipEstado[a.estado]}" title={ESTADOS[a.estado].explicacion}>{ESTADOS[a.estado].etiqueta}</span>
    </div>
  </header>

  <blockquote class="rounded-md bg-anden px-3 py-2">
    <p class="text-xs text-tinta-3">{a.automatica ? 'La detectó el sistema' : (a.reportadaPor?.nombre ?? 'Sin autor')}, {fecha(a.creadaEn)}</p>
    {#if a.partes.length}<p class="mt-0.5 text-sm"><span class="text-tinta-3">Partes:</span> {a.partes.join(', ')}</p>{/if}
    <p class="mt-0.5 text-sm whitespace-pre-line">{a.descripcion}</p>
  </blockquote>

  {#if resuelta}
    <p class="text-sm">
      <span class="text-tinta-3">Resolvió {a.resueltaPor?.nombre ?? 'alguien'}{a.resueltaEn ? `, ${fecha(a.resueltaEn)}` : ''}:</span>
      {a.resolucion ?? 'sin nota'}
    </p>
  {/if}
  <p class="text-xs text-tinta-3">{enQueVa(a, ahora)}</p>

  {#if a.puede.editar || a.puede.resolver}
    <footer class="flex flex-wrap justify-end gap-2">
      {#if a.puede.editar}<Boton tam="sm" onclick={() => oneditar(a)}>Corregir</Boton>{/if}
      {#if a.puede.resolver}<Boton tam="sm" variante="principal" icono="check" onclick={() => onresolver(a)}>Resolver</Boton>{/if}
    </footer>
  {/if}
</article>
