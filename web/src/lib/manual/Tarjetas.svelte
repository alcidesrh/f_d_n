<script lang="ts">
  /** Lo que cuelga de un tema (o la raíz, en la portada): ícono, título, resumen y cuántos tutoriales tiene dentro. */
  import { iconoDe, recorrer } from '#lib/dominio/manual/reglas.ts'
  import type { NodoManual } from '#lib/dominio/manual/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'

  let { nodos }: { nodos: NodoManual[] } = $props()

  function pie(n: NodoManual): string {
    if (n.entrada.tipo === 'tutorial') return 'Tutorial'
    const t = recorrer(n.hijos).filter((h) => h.entrada.tipo === 'tutorial').length
    return t === 1 ? '1 tutorial' : `${t} tutoriales`
  }
</script>

<div class="grid gap-3 @2xl:grid-cols-2">
  {#each nodos as n (n.entrada.id)}
    <a href="/manual/{n.entrada.id}" class="group flex items-start gap-3 rounded-lg border border-linea bg-papel p-4 hover:border-tinta-3">
      <span class="grid size-10 shrink-0 place-items-center rounded-md {n.entrada.tipo === 'tema' ? 'bg-jade-suave text-jade' : 'bg-realce text-tinta-2'}">
        <Icono nombre={iconoDe(n.entrada)} />
      </span>
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-2">
          <span class="truncate font-medium">{n.entrada.titulo}</span>
          {#if !n.entrada.visible}<Pastilla etiqueta="Borrador" severidad="warn" />{/if}
        </span>
        {#if n.entrada.resumen}<span class="mt-0.5 line-clamp-2 block text-sm text-tinta-2">{n.entrada.resumen}</span>{/if}
        <span class="mt-1.5 block text-xs text-tinta-3">{pie(n)}</span>
      </span>
      <Icono nombre="chevron-right" class="mt-2 text-tinta-3 group-hover:text-tinta-2" />
    </a>
  {/each}
</div>
