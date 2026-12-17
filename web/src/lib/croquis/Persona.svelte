<script lang="ts">
  /**
   * Alguien sentado, visto desde arriba y de frente al frente del bus:
   * rodillas, hombros y cabeza. Toma el color del asiento (`currentColor`); la
   * cabeza queda clara para que se lea el número encima.
   */
  let { llega = false }: { llega?: boolean } = $props()
</script>

<svg viewBox="0 0 40 40" class="persona" class:llega aria-hidden="true" focusable="false">
  <rect class="rodilla" x="11.5" y="3.5" width="7" height="12" rx="3.5" />
  <rect class="rodilla" x="21.5" y="3.5" width="7" height="12" rx="3.5" />
  <rect class="hombros" x="6.5" y="14.5" width="27" height="12.5" rx="6.25" />
  <circle class="cabeza" cx="20" cy="20.5" r="8.5" />
</svg>

<style>
  .persona {
    position: absolute;
    inset: 6%;
    width: 88%;
    height: 88%;
    pointer-events: none;
  }
  .rodilla {
    fill: currentColor;
    opacity: 0.4;
  }
  .hombros {
    fill: currentColor;
    opacity: 0.85;
  }
  .cabeza {
    fill: var(--papel);
    stroke: currentColor;
    stroke-width: 1.6;
  }
  /* Recién sentado: aparece mientras quien caminaba se desvanece. */
  .llega {
    animation: sentarse calc(240ms * var(--ap-movimiento)) ease-out both;
  }
  @keyframes sentarse {
    from {
      opacity: 0;
      transform: scale(1.12);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .llega {
      animation: none;
    }
  }
</style>
