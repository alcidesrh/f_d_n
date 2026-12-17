<script lang="ts">
  /**
   * «Instalar la app»: solo aparece si el navegador permite instalar la página
   * o si es un iPhone (ahí abre los pasos). Va en el menú del teléfono y en el pie.
   */
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { instalacion } from './instalacion.svelte.ts'

  let { donde, alElegir }: { donde: 'menu' | 'pie'; alElegir?: () => void } = $props()
  const lengua = usarIdioma()

  function instalar() {
    alElegir?.()
    void instalacion.instalar()
  }
</script>

{#if instalacion.disponible}
  {#if donde === 'menu'}
    <button type="button" onclick={instalar} class="flex w-full items-center gap-3 rounded-xl bg-flota-suave px-3 py-3 text-left text-base font-semibold text-flota hover:bg-flota hover:text-papel">
      <Icono nombre="instalar" />{lengua.t('app.instalar')}
    </button>
  {:else}
    <button type="button" onclick={instalar} class="inline-flex items-center gap-2.5 self-start rounded-lg border border-white/25 px-3 py-2 text-sm font-medium text-papel hover:bg-white/10">
      <Icono nombre="instalar" tam={18} />{lengua.t('app.instalar')}
    </button>
  {/if}
{/if}
