<script lang="ts">
  import '../app.css'
  import { QueryClient, QueryClientProvider } from '@tanstack/svelte-query'
  import { onMount } from 'svelte'
  import { apariencia } from '#lib/estado/apariencia.svelte.ts'
  import { appInstalable } from '#lib/pwa/app.svelte.ts'
  import Avisos from '#lib/ui/Avisos.svelte'

  let { children } = $props()

  const consultas = new QueryClient({
    defaultOptions: { queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false } },
  })

  onMount(() => {
    apariencia.iniciar()
    appInstalable.iniciar()
  })
</script>

<QueryClientProvider client={consultas}>
  {@render children()}
  <Avisos />
</QueryClientProvider>
