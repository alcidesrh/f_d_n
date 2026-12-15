<script lang="ts">
  /**
   * Lo que pide atención hoy (calculado por el servidor): siempre con ícono y
   * texto, las críticas primero. Si trae a dónde ir y el usuario puede entrar,
   * se abre desde ahí.
   */
  import type { Alerta, NivelAlerta } from '#lib/dominio/tablero/types.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { alertas, destino }: { alertas: Alerta[]; destino: (ruta: string | null) => string | null } = $props()
  const ESTILO: Record<NivelAlerta, { icono: string; tono: string; fondo: string; texto: string }> = {
    critico: { icono: 'error', tono: 'text-rojo', fondo: 'bg-rojo-suave', texto: 'Urgente' },
    alerta: { icono: 'warning', tono: 'text-ambar', fondo: 'bg-ambar-suave', texto: 'Atención' },
    aviso: { icono: 'info', tono: 'text-tinta-2', fondo: 'bg-realce', texto: 'Aviso' },
  }
  const ORDEN: Record<NivelAlerta, number> = { critico: 0, alerta: 1, aviso: 2 }
  const ordenadas = $derived([...alertas].sort((a, b) => ORDEN[a.nivel] - ORDEN[b.nivel]))
</script>

{#if ordenadas.length}
  <ul class="flex flex-col gap-2" aria-label="Lo que pide atención">
    {#each ordenadas as a (a.codigo)}
      {@const e = ESTILO[a.nivel]}
      {@const href = destino(a.destino)}
      <li class="flex items-start gap-3 rounded-md px-4 py-3 {e.fondo}">
        <span class="mt-0.5 {e.tono}"><Icono nombre={e.icono} /></span>
        <div class="min-w-0 flex-1">
          <p class="font-semibold"><span class="sr-only">{e.texto}: </span>{a.titulo}</p>
          <p class="text-sm text-tinta-2">{a.detalle}</p>
        </div>
        {#if href}<a {href} class="shrink-0 self-center text-sm font-semibold text-tinta underline-offset-2 hover:underline">Revisar</a>{/if}
      </li>
    {/each}
  </ul>
{/if}
