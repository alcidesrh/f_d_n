<script lang="ts">
  /**
   * Avisos del piloto: lo que le manda la empresa, sin respuesta. Son los
   * mensajes de su canal del sistema en el chat: los automáticos (lo
   * asignaron a una salida, la anularon) y los que escriben logística o
   * administración. Lo que no había leído al entrar queda marcado.
   */
  import { goto } from '$app/navigation'
  import { untrack } from 'svelte'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import { segmentos } from '#lib/dominio/chat/modelo.ts'
  import { enlaceInterno } from '#lib/dominio/piloto/avisos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const canal = $derived(chat.canalAvisos)
  let leidoAlEntrar = $state(Number.POSITIVE_INFINITY)
  let trayendo = $state(false)
  const avisos = $derived([...(canal ? (chat.mensajes[canal] ?? []) : [])].filter((m) => !m.eliminado).reverse())

  $effect(() => {
    const id = canal
    if (!id) return
    untrack(() => {
      leidoAlEntrar = chat.canal(id)?.leidoHasta ?? 0
      void chat.abrir(id)
    })
    return () => chat.cerrar(id)
  })

  const formato = new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' })

  /** Un enlace a la propia app se abre dentro; uno de afuera, en el navegador del teléfono. */
  function abrirEnlace(e: MouseEvent, url: string) {
    const interno = enlaceInterno(url, location.origin)
    if (!interno) return
    e.preventDefault()
    void goto(interno)
  }

  async function anteriores() {
    if (!canal) return
    trayendo = true
    try {
      await chat.cargarAnteriores(canal)
    } finally {
      trayendo = false
    }
  }
</script>

<div class="flex flex-col gap-4">
  <p class="text-sm text-tinta-2">Lo que le avisa la empresa. Estos avisos no se responden: para hablar con logística, use el chat.</p>

  {#if !chat.listo || (canal && !chat.mensajes[canal])}
    <div class="flex flex-col gap-2" aria-hidden="true">
      {#each [0, 1, 2] as i (i)}<div class="h-20 animate-pulse rounded-lg bg-realce"></div>{/each}
    </div>
  {:else if !avisos.length}
    <div class="flex flex-col items-center gap-2 py-14 text-center">
      <Icono nombre="notifications-outline" tam={36} class="text-tinta-3" />
      <p class="text-sm text-tinta-3">Todavía no tiene avisos.</p>
    </div>
  {:else}
    <ol class="flex flex-col gap-2">
      {#each avisos as m (m.id)}
        {@const nuevo = m.id > leidoAlEntrar}
        <li class="relative overflow-hidden rounded-lg border bg-papel p-4 {nuevo ? 'border-jade/50' : 'border-linea'}">
          {#if nuevo}<span class="absolute inset-y-0 left-0 w-1 bg-jade" aria-hidden="true"></span>{/if}
          <p class="text-[0.95rem] leading-relaxed whitespace-pre-line">
            {#each segmentos(m.texto) as s, i (i)}
              {#if 'url' in s}
                <a href={s.url} target="_blank" rel="noopener" class="break-all text-jade underline underline-offset-2" onclick={(e) => abrirEnlace(e, s.url)}>{s.url}</a>
              {:else}{s.texto}{/if}
            {/each}
          </p>
          <p class="mt-2 flex items-center gap-2 text-xs text-tinta-3">
            {#if nuevo}<span class="font-medium text-jade">Nuevo</span>{/if}
            <time datetime={m.fecha}>{formato.format(new Date(m.fecha))}</time>
          </p>
        </li>
      {/each}
    </ol>
    {#if canal && !chat.completos[canal]}
      <Boton variante="quieto" ocupado={trayendo} onclick={anteriores}>Ver avisos anteriores</Boton>
    {/if}
  {/if}
</div>
