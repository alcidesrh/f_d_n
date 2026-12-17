<script lang="ts">
  /** Las últimas corridas de una tarea: cuándo, cuánto, cómo terminó y quién la pidió. */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { describirResumen, duracion, type Corrida, type TareaProgramada } from '#lib/dominio/programador/tareas.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { fetchHistorial } from './api.ts'

  let { tarea, dias, oncerrar }: { tarea: TareaProgramada; dias: number; oncerrar: () => void } = $props()

  const PUNTO = { ok: 'bg-jade', error: 'bg-rojo', omitida: 'bg-linea-2' } as const
  const ETIQUETA = { ok: 'Bien', error: 'Falló', omitida: 'Omitida' } as const
  const fecha = (iso: string) => new Intl.DateTimeFormat('es-GT', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(iso))

  let corridas = $state.raw<Corrida[]>([])
  let cargando = $state(false)

  async function cargar() {
    cargando = true
    try {
      corridas = (await fetchHistorial(tarea.codigo, 200)).corridas
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cargando = false
    }
  }
  onMount(cargar)
</script>

<Dialogo titulo="Historial: {tarea.nombre}" ancho="lg" bind:abierto={() => true, (v) => !v && oncerrar()}>
  {#if cargando && !corridas.length}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !corridas.length}
    <p class="text-sm text-tinta-2">Sin corridas en los últimos {dias} días.</p>
  {:else}
    <ol class="flex flex-col">
      {#each corridas as c, i (i)}
        <li class="relative flex gap-3 pb-3 pl-1">
          <span class="relative z-10 mt-1.5 size-2.5 shrink-0 rounded-full {PUNTO[c.resultado]}" aria-hidden="true"></span>
          {#if i < corridas.length - 1}<span class="absolute top-4 bottom-0 left-[8px] w-px bg-linea" aria-hidden="true"></span>{/if}
          <div class="min-w-0 flex-1">
            <span class="block text-sm"><span class="font-medium">{ETIQUETA[c.resultado]}</span>, {fecha(c.inicio)}{c.duracionMs !== null ? `, ${duracion(c.duracionMs)}` : ''}<span class="text-tinta-3">, {c.quien ? `a mano por ${c.quien}` : 'por el horario'}</span></span>
            {#if c.error}<span class="block text-xs break-words text-rojo">{c.error}</span>
            {:else if describirResumen(c.resumen)}<span class="block text-xs break-words text-tinta-3">{describirResumen(c.resumen)}</span>{/if}
          </div>
        </li>
      {/each}
    </ol>
  {/if}
  {#snippet pie()}
    <Boton variante="quieto" icono="refresh" ocupado={cargando} onclick={cargar}>Actualizar</Boton>
    <Boton onclick={oncerrar}>Cerrar</Boton>
  {/snippet}
</Dialogo>
