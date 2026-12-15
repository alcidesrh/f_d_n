<script lang="ts">
  /**
   * Las pantallas del personal van en su armazón. El chat también vive aquí,
   * pero lo abren las tres apps: en la de agencias y en la de pilotos lleva
   * el armazón de esa app, con sus pestañas.
   */
  import { esAppAgencia, esAppPiloto } from '#lib/dominio/apps.ts'
  import ArmazonAgencia from '#lib/shell/ArmazonAgencia.svelte'
  import ArmazonPersonal from '#lib/shell/ArmazonPersonal.svelte'
  import ArmazonPiloto from '#lib/shell/ArmazonPiloto.svelte'

  let { children } = $props()
  const Armazon = esAppAgencia() ? ArmazonAgencia : esAppPiloto() ? ArmazonPiloto : ArmazonPersonal
</script>

<Armazon>{@render children()}</Armazon>
