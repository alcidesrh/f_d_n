<script lang="ts">
  /** El nombre de la empresa con su trazo: dos estaciones y la ruta entre ellas. */
  let { claro = false }: { claro?: boolean } = $props()
</script>

<span class="marca" class:claro>
  <svg viewBox="0 0 32 20" width="32" height="20" aria-hidden="true" class="shrink-0">
    <path d="M5 14 C 12 14, 14 5, 27 6" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" class="trazo" />
    <circle cx="5" cy="14" r="3.4" fill="currentColor" />
    <circle cx="27" cy="6" r="3.4" class="destino" />
  </svg>
  <span class="leading-none">
    <span class="block text-[0.68rem] font-medium tracking-[0.02em] opacity-70">Transportes</span>
    <span class="nombre block">Fuente del Norte</span>
  </span>
</span>

<style>
  .marca {
    display: inline-flex;
    align-items: center;
    gap: 0.55rem;
    color: var(--color-flota);
  }
  .marca.claro {
    color: var(--color-papel);
  }
  .nombre {
    font-size: 1.15rem;
    font-weight: 700;
    font-stretch: 78%;
    letter-spacing: -0.015em;
    margin-top: 0.1rem;
  }
  .destino {
    fill: var(--color-papel);
    stroke: currentColor;
    stroke-width: 2.4;
  }
  .claro .destino {
    fill: var(--color-flota);
  }
</style>
