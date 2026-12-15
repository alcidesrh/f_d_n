<script lang="ts">
  /**
   * Las agencias por los días de venta que cubre su saldo (saldo entre lo que
   * vendió por día la última semana), las más justas primero. Sin saldo deja
   * de vender: menos de un día es urgente; menos de tres, hay que avisarle.
   */
  import { dinero } from '#lib/dominio/tablero/formato.ts'
  import type { AgenciaCobertura } from '#lib/dominio/tablero/types.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { agencias, saldos = null }: { agencias: AgenciaCobertura[]; saldos?: string | null } = $props()
  type Nivel = 'critico' | 'alerta' | 'bien' | 'sinVenta'
  const nivel = (a: AgenciaCobertura): Nivel => (a.cobertura === null ? 'sinVenta' : a.cobertura < 1 ? 'critico' : a.cobertura < 3 ? 'alerta' : 'bien')
  const ESTILO: Record<Nivel, { icono: string; tono: string; texto: string }> = {
    critico: { icono: 'error', tono: 'text-rojo', texto: 'Recargar ya' },
    alerta: { icono: 'warning', tono: 'text-ambar', texto: 'Avisarle' },
    bien: { icono: 'check-circle', tono: 'text-jade', texto: 'Cubierta' },
    sinVenta: { icono: 'remove', tono: 'text-tinta-3', texto: 'Sin venta reciente' },
  }
  const dias = (c: number | null) => (c === null ? '—' : c < 1 ? 'menos de 1 día' : `${c.toFixed(c < 10 ? 1 : 0)} días`)
</script>

<div class="flex flex-col gap-1">
  {#if !agencias.length}
    <p class="py-6 text-center text-sm text-tinta-3">Ninguna agencia vendió esta semana.</p>
  {/if}
  {#each agencias.slice(0, 8) as a (a.id)}
    {@const e = ESTILO[nivel(a)]}
    <div class="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b border-dashed border-linea py-2 last:border-b-0">
      <span class={e.tono}><Icono nombre={e.icono} /></span>
      <div class="min-w-0">
        <div class="truncate font-medium">{a.nombre}</div>
        <div class="text-sm text-tinta-3">Saldo {dinero(a.saldo, true)}, vende {dinero(a.ventaDiaria, true)} al día</div>
      </div>
      <div class="text-right">
        <div class="font-semibold tabular-nums {e.tono}">{dias(a.cobertura)}</div>
        <div class="text-xs text-tinta-3">{e.texto}</div>
      </div>
    </div>
  {/each}
  {#if saldos}<a href={saldos} class="mt-2 self-start text-sm font-medium text-jade underline-offset-2 hover:underline">Ver los saldos de las agencias</a>{/if}
</div>
