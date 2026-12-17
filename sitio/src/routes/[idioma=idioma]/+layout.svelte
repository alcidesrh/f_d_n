<script lang="ts">
  import { browser } from '$app/env'
  import { crearLengua, ponerLengua } from '#lib/i18n/contexto.ts'
  import { guardarIdioma } from '#lib/i18n/idiomas.ts'
  import Encabezado from '#lib/marco/Encabezado.svelte'
  import Pie from '#lib/marco/Pie.svelte'

  let { data, children } = $props()

  const lengua = $derived(crearLengua(data.idioma, data.mensajes))
  ponerLengua(() => lengua)

  $effect(() => {
    if (browser) {
      guardarIdioma(data.idioma)
      document.documentElement.lang = data.idioma
    }
  })
</script>

<a href="#contenido" class="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-papel focus:px-4 focus:py-2 focus:shadow-boleto">
  {lengua.t('nav.saltar')}
</a>
<div class="flex min-h-dvh flex-col">
  <Encabezado />
  <main id="contenido" class="flex-1">
    {@render children()}
  </main>
  <Pie />
</div>
