<script lang="ts">
  /** Comandos que solo se corren en el servidor (make, docker compose): aquí se copian, la aplicación no maneja Docker. */
  import { agrupar, type ComandoServidor } from '#lib/dominio/consola/comandos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { comandos }: { comandos: ComandoServidor[] } = $props()
  const grupos = $derived(agrupar(comandos))

  async function copiar(texto: string) {
    try {
      await navigator.clipboard.writeText(texto)
      avisos.exito(`Copiado: ${texto}`)
    } catch {
      avisos.aviso('El navegador no dejó copiar: selecciónalo a mano.')
    }
  }
</script>

<section class="@container flex flex-col gap-4" aria-labelledby="comandos-servidor">
  <div>
    <h2 id="comandos-servidor" class="font-semibold">En el servidor</h2>
    <p class="text-sm text-tinta-2">Se corren en la VPS desde <code>/root/f_d_n</code>, por SSH: la aplicación no tiene acceso a Docker ni al checkout. Toca uno para copiarlo.</p>
  </div>
  {#each grupos as g (g.grupo)}
    <div class="flex flex-col">
      <h3 class="pb-1 text-sm font-medium text-tinta-2">{g.grupo}</h3>
      <ul class="flex flex-col divide-y divide-linea border-y border-linea">
        {#each g.items as c (c.comando)}
          <li class="grid gap-1 py-2 @3xl:grid-cols-[minmax(16rem,2fr)_minmax(0,3fr)] @3xl:items-baseline @3xl:gap-4">
            <button type="button" class="inline-flex max-w-full items-center gap-2 justify-self-start rounded-md bg-realce px-2 py-1 text-left hover:bg-linea" title="Copiar «{c.comando}»" onclick={() => copiar(c.comando)}>
              <code class="text-[13px] [overflow-wrap:anywhere]">{c.comando}</code>
              <Icono nombre="content-copy-outline" tam={16} class="shrink-0 text-tinta-3" />
            </button>
            <span class="text-sm text-tinta-2">{c.descripcion}</span>
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</section>
