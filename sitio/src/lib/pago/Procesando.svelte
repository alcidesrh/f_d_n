<script lang="ts">
  /** Mientras el banco responde: la pantalla se cubre y pide no cerrarla. */
  import { usarIdioma } from '#lib/i18n/contexto.ts'

  let { texto }: { texto: string } = $props()
  const lengua = usarIdioma()
</script>

<div class="fixed inset-0 z-[100] grid place-items-center bg-papel/60 p-4 backdrop-blur-md" role="status" aria-label={texto}>
  <div class="flex w-full max-w-sm flex-col items-center gap-4 text-center">
    <p class="font-semibold text-flota">{texto}</p>
    <div class="progreso h-1 w-full overflow-hidden rounded-full bg-flota-suave"><span></span></div>
    <p class="text-sm text-tinta">{lengua.t('pago.noCierre')}</p>
  </div>
</div>

<style>
  .progreso span {
    display: block;
    width: 40%;
    height: 100%;
    border-radius: 999px;
    background: var(--color-flota);
    animation: avanza 1.2s ease-in-out infinite;
  }
  @keyframes avanza {
    from {
      transform: translateX(-100%);
    }
    to {
      transform: translateX(250%);
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .progreso span {
      animation: none;
      width: 100%;
      opacity: 0.6;
    }
  }
</style>
