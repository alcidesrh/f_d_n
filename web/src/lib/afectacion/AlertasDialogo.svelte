<script lang="ts">
  /**
   * Las afectaciones graves y urgentes que reportan los pilotos interrumpen
   * la sesión de quien las atiende. No se cierra sin revisarlas: «Revisar»
   * lleva a la afectación y da por vistas las que estaban a la vista, solo en
   * esta sesión; en la siguiente vuelven a salir si siguen sin resolver.
   */
  import { goto } from '$app/navigation'
  import { PRIORIDADES } from '#lib/dominio/afectacion/reglas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { alertasAfectacion as alertas } from './alertas.svelte.ts'

  const titulo = $derived.by(() => {
    const p = alertas.pendientes
    if (p.length !== 1) return `${p.length} afectaciones por atender`
    return p[0]!.prioridad === 'urgente' ? 'Afectación urgente' : 'Afectación grave'
  })
  const hora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' }).format(new Date(iso))

  function revisar(id: number) {
    alertas.revisar(alertas.pendientes.map((a) => a.id))
    void goto(`/afectaciones?vista=abiertas&id=${id}`)
  }
</script>

{#if alertas.pendientes.length}
  <Dialogo titulo={titulo} descripcion="La reportó un piloto y todavía nadie la resuelve." ancho="md" cerrable={false} abierto={true}>
    <ul class="flex flex-col gap-3">
      {#each alertas.pendientes as a (a.id)}
        <li class="relative flex flex-col gap-2 overflow-hidden rounded-lg border border-linea py-3 pr-3 pl-4">
          <span class="absolute inset-y-0 left-0 w-1 {a.prioridad === 'urgente' ? 'bg-rojo' : 'bg-ambar'}" aria-hidden="true"></span>
          <div class="flex items-start gap-2">
            <div class="min-w-0 flex-1">
              <p class="font-semibold">{a.tipo} <span class="font-normal text-tinta-3 tabular-nums">N.º {a.id}</span></p>
              <p class="text-xs text-tinta-3">{a.lugar}{a.reportadaPor ? `, ${a.reportadaPor}` : ''}, {hora(a.creadaEn)}</p>
            </div>
            <span class="rounded px-2 py-0.5 text-xs font-medium {a.prioridad === 'urgente' ? 'bg-rojo-suave text-rojo' : 'bg-ambar-suave text-ambar'}">{PRIORIDADES[a.prioridad].etiqueta}</span>
          </div>
          {#if a.partes.length}<p class="text-sm"><span class="text-tinta-3">Partes:</span> {a.partes.join(', ')}</p>{/if}
          <p class="line-clamp-3 text-sm whitespace-pre-line">{a.descripcion}</p>
          <div class="flex justify-end"><Boton tam="sm" variante="principal" onclick={() => revisar(a.id)}>Revisar</Boton></div>
        </li>
      {/each}
    </ul>
  </Dialogo>
{/if}
