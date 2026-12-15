<script lang="ts">
  /**
   * Bitácora de un registro: quién hizo qué y cuándo, de lo más viejo a lo
   * más nuevo, como una línea de tiempo. Otro `id` se carga en el mismo diálogo.
   */
  import type { Snippet } from 'svelte'
  import { HttpError } from '#lib/api/http.ts'
  import { lineasDeDetalle, quien } from '#lib/dominio/bitacora/formato.ts'
  import type { Bitacora, TipoBitacora } from '#lib/dominio/bitacora/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { fetchBitacora } from './api.ts'

  let { tipo, id, oncerrar, navegador }: { tipo: TipoBitacora; id: number; oncerrar: () => void; navegador?: Snippet } = $props()

  const TITULOS: Record<TipoBitacora, string> = { salida: 'de la salida', boleto: 'del boleto', encomienda: 'de la encomienda', usuario: 'de los accesos del usuario', rol: 'del rol', autorizacion: 'de la autorización' }
  const formato = new Intl.DateTimeFormat('es-GT', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'America/Guatemala' })

  let bitacora = $state<Bitacora | null>(null)
  let error = $state('')
  let pedido = 0

  $effect(() => {
    const n = ++pedido
    bitacora = null
    error = ''
    fetchBitacora(tipo, id).then(
      (b) => n === pedido && (bitacora = b),
      (e) => n === pedido && (error = e instanceof HttpError && e.status === 403 ? 'No tiene permiso para ver esta bitácora.' : 'No se pudo cargar la bitácora.'),
    )
  })
</script>

<Dialogo titulo="Bitácora {TITULOS[tipo]} {id}" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
  {:else if !bitacora}
    <div class="h-36 animate-pulse rounded-md bg-realce"></div>
  {:else}
    <p class="mb-4 text-sm text-tinta-2">{bitacora.etiqueta}</p>
    {#if !bitacora.entradas.length}
      <p class="py-6 text-center text-sm text-tinta-3">Sin movimientos registrados. Los registros que vienen del sistema anterior no traen bitácora.</p>
    {:else}
      <ol class="flex flex-col">
        {#each bitacora.entradas as e (e.id)}
          <li class="relative border-l-2 border-linea pb-4 pl-4 last:pb-0">
            <span class="absolute top-1.5 -left-[5px] size-2 rounded-full bg-tinta-3"></span>
            <div class="flex flex-wrap items-baseline justify-between gap-x-3">
              <span class="font-semibold">{e.etiqueta}</span>
              <time class="text-xs tabular-nums text-tinta-3" datetime={e.fecha}>{formato.format(new Date(e.fecha))}</time>
            </div>
            <div class="text-sm text-tinta-2">{quien(e)}</div>
            {#each lineasDeDetalle(tipo, e) as linea (linea)}<div class="text-sm">{linea}</div>{/each}
          </li>
        {/each}
      </ol>
    {/if}
  {/if}
  {#snippet pie()}
    {@render navegador?.()}
    <Boton onclick={oncerrar}>Cerrar</Boton>
  {/snippet}
</Dialogo>
