<script lang="ts">
  /** Cambia de idioma en la misma página (los enlaces son las versiones de la página en cada idioma). */
  import { DropdownMenu } from 'bits-ui'
  import { browser } from '$app/env'
  import { BASE as base } from '#lib/base.ts'
  import { page } from '$app/state'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { IDIOMAS, NOMBRES_IDIOMA, type Idioma } from '#lib/i18n/idiomas.ts'
  import Icono from '#lib/ui/Icono.svelte'

  const lengua = usarIdioma()
  /** En el prerender no hay consulta (ni se puede leer). */
  const enIdioma = (i: Idioma) => page.url.pathname.replace(new RegExp(`^${base}/[a-z]{2}`), `${base}/${i}`) + (browser ? page.url.search : '')
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="btn btn-texto gap-1.5 uppercase" aria-label={lengua.t('nav.idioma')}>
    <Icono nombre="idioma" tam={18} />
    <span class="text-sm">{lengua.idioma}</span>
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content align="end" sideOffset={6} class="boleto z-50 min-w-40 p-1.5">
      {#each IDIOMAS as i (i)}
        <DropdownMenu.Item class="rounded-lg outline-none data-highlighted:bg-flota-suave">
          {#snippet child({ props })}
            <a {...props} href={enIdioma(i)} hreflang={i} lang={i} class="flex items-center justify-between gap-6 rounded-lg px-3 py-2 text-sm no-underline data-highlighted:bg-flota-suave" aria-current={i === lengua.idioma ? 'true' : undefined}>
              {NOMBRES_IDIOMA[i]}
              {#if i === lengua.idioma}<Icono nombre="bien" tam={16} class="text-peten" />{/if}
            </a>
          {/snippet}
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
