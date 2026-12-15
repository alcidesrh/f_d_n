<script lang="ts">
  /**
   * Las cifras de la vista previa: las que importan, grandes y con la letra
   * de los letreros; las demás, en renglones con el número a la derecha. Lo
   * que conviene revisar antes de cerrar va en ámbar.
   */
  import type { Cifra } from '#lib/dominio/reporte/tipos.ts'

  let { cifras, etiquetas = [], nota = null }: { cifras: Cifra[]; etiquetas?: string[]; nota?: string | null } = $props()

  const grandes = $derived(cifras.filter((c) => c.destacada))
  const demas = $derived(cifras.filter((c) => !c.destacada))
  const valor = (v: string | number) => (typeof v === 'number' ? v.toLocaleString('es-GT') : v)
</script>

<div class="flex flex-col gap-4">
  {#if grandes.length}
    <div class="grid gap-3 {grandes.length > 1 ? '@sm:grid-cols-2' : ''}">
      {#each grandes as c (c.etiqueta)}
        <div class="min-w-0">
          <p class="text-sm text-tinta-2">{c.etiqueta}</p>
          <p class="letrero text-4xl leading-tight font-bold tabular-nums {c.alerta ? 'text-ambar' : 'text-tinta'}">{valor(c.valor)}</p>
        </div>
      {/each}
    </div>
  {/if}

  {#if demas.length}
    <dl class="divide-y divide-linea border-y border-linea text-sm">
      {#each demas as c (c.etiqueta)}
        <div class="flex items-baseline justify-between gap-3 py-2">
          <dt class="flex items-center gap-2 text-tinta-2">
            {#if c.alerta}<span class="size-1.5 shrink-0 rounded-full bg-ambar" aria-hidden="true"></span>{/if}{c.etiqueta}
          </dt>
          <dd class="font-semibold tabular-nums {c.alerta ? 'text-ambar' : ''}">{valor(c.valor)}</dd>
        </div>
      {/each}
    </dl>
  {/if}

  {#if etiquetas.length}
    <ul class="flex flex-wrap gap-1.5" aria-label="Lo que trae el reporte">
      {#each etiquetas as e (e)}<li class="rounded-full bg-realce px-2.5 py-1 text-xs text-tinta-2">{e}</li>{/each}
    </ul>
  {/if}

  {#if nota}<p class="text-sm text-tinta-2">{nota}</p>{/if}
</div>
