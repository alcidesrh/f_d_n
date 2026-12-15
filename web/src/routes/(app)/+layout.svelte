<script lang="ts">
  /**
   * Las pantallas del personal van en su armazón. El chat también vive aquí,
   * pero lo abren las tres apps: en la de agencias lleva el armazón de la
   * agencia, con sus pestañas.
   */
  import { esAppAgencia } from '#lib/dominio/apps.ts'
  import ArmazonAgencia from '#lib/shell/ArmazonAgencia.svelte'
  import ArmazonPersonal from '#lib/shell/ArmazonPersonal.svelte'

  let { children } = $props()
  const Armazon = esAppAgencia() ? ArmazonAgencia : ArmazonPersonal
</script>

<Armazon>{@render children()}</Armazon>
