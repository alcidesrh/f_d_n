<script lang="ts">
  /** El número de mensajes sin leer sobre un ícono de navegación. */
  let { n, class: clase = '' }: { n: number; class?: string } = $props()
</script>

{#if n > 0}
  <span class="pointer-events-none absolute grid h-[1.125rem] min-w-[1.125rem] place-items-center rounded-full bg-jade px-1 text-[0.68rem] leading-none font-semibold text-sobre-jade tabular-nums ring-2 ring-papel {clase}" aria-hidden="true">
    {n > 99 ? '99+' : n}
  </span>
{/if}
