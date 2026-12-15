<script lang="ts">
  import ArmazonPiloto from '#lib/shell/ArmazonPiloto.svelte'

  let { children } = $props()
</script>

<ArmazonPiloto>{@render children()}</ArmazonPiloto>
