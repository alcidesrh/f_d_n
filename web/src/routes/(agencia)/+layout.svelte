<script lang="ts">
  import ArmazonAgencia from '#lib/shell/ArmazonAgencia.svelte'

  let { children } = $props()
</script>

<ArmazonAgencia>{@render children()}</ArmazonAgencia>
