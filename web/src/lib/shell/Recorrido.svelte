<script lang="ts">
  /**
   * Las últimas cuatro pantallas visitadas en la cabecera, sin repetir: cada una
   * con su ícono y su nombre; la actual al final y sin enlace. Se guardan en la
   * pestaña (sessionStorage), así sobreviven a recargar la página.
   */
  import { afterNavigate } from '$app/navigation'
  import { page } from '$app/state'
  import Icono from '#lib/ui/Icono.svelte'
  import { anotarPaso, leerPasos, type Paso } from './recorrido.ts'

  const CLAVE = 'fdn.recorrido'

  let pasos = $state<Paso[]>(typeof sessionStorage === 'undefined' ? [] : leerPasos(sessionStorage.getItem(CLAVE)))

  afterNavigate(() => {
    const p = page.data.pantalla
    if (!p || p.publica) return
    pasos = anotarPaso(pasos, { pantalla: p.name, href: `${page.url.pathname}${page.url.search}`, titulo: p.titulo, icono: p.icono ?? 'article-outline' })
    try {
      sessionStorage.setItem(CLAVE, JSON.stringify(pasos))
    } catch {
      // Sin almacenamiento (modo privado lleno): el recorrido dura lo que la página.
    }
  })

  /** En pantallas angostas se ven menos pasos: siempre la actual, luego de atrás hacia adelante. */
  const VISIBLE = ['flex', 'hidden sm:flex', 'hidden lg:flex', 'hidden xl:flex']
  const visible = (i: number) => VISIBLE[pasos.length - 1 - i] ?? 'hidden'
</script>

<nav aria-label="Pantallas visitadas" class="min-w-0">
  <ol class="flex min-w-0 items-center gap-1 text-sm">
    {#each pasos as paso, i (paso.pantalla)}
      {@const actual = i === pasos.length - 1}
      <li class="{visible(i)} min-w-0 items-center gap-1 {actual ? 'shrink-0' : 'shrink'}">
        {#if actual}
          <span class="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 font-medium text-tinta" aria-current="page">
            <Icono nombre={paso.icono.replace(/-outline$/, '')} tam={18} class="flex-none text-jade" />
            <span class="max-w-[16rem] truncate">{paso.titulo}</span>
          </span>
        {:else}
          <a href={paso.href} class="flex min-w-0 items-center gap-1.5 rounded-md px-2 py-1 text-tinta-2 hover:bg-realce hover:text-tinta" title={paso.titulo}>
            <Icono nombre={paso.icono} tam={18} class="flex-none" />
            <span class="max-w-[11rem] truncate">{paso.titulo}</span>
          </a>
          <Icono nombre="chevron-right" tam={16} class="flex-none text-tinta-3" />
        {/if}
      </li>
    {/each}
  </ol>
</nav>
