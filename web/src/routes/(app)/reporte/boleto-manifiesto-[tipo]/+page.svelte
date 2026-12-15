<script lang="ts">
  /**
   * Manifiesto interno y del piloto: se elige la salida y se abre el PDF. Es
   * el mismo de «Manifiestos» en una salida y en el chequeo. Permiso
   * `salida.ver`.
   */
  import { page } from '$app/state'
  import { horaDe } from '#lib/dominio/salida/filtro.ts'
  import type { SalidaFila, TipoManifiesto } from '#lib/dominio/salida/types.ts'
  import MarcoReporte from '#lib/reporte/MarcoReporte.svelte'
  import SalidaDelDia from '#lib/reporte/SalidaDelDia.svelte'
  import EstadoSalida from '#lib/salida/EstadoSalida.svelte'
  import { abrirManifiesto } from '#lib/salida/manifiesto.ts'
  import Pendiente from '#lib/shell/Pendiente.svelte'
  import Boton from '#lib/ui/Boton.svelte'

  const TEXTOS: Record<TipoManifiesto, { titulo: string; descripcion: string }> = {
    interno: { titulo: 'Manifiesto interno', descripcion: 'Los boletos de la salida por lugar de emisión, con sus importes, para uso interno de la empresa.' },
    piloto: { titulo: 'Manifiesto del piloto', descripcion: 'Los pasajeros por asiento, con su nacionalidad y documento, y el espacio para las firmas.' },
  }

  const tipo = $derived(page.params.tipo as TipoManifiesto)
  const info = $derived(Object.hasOwn(TEXTOS, tipo) ? TEXTOS[tipo] : null)
  let salida = $state<number | null>(null)
  let fila = $state.raw<SalidaFila | null>(null)
  let generando = $state(false)

  async function generar() {
    if (!salida) return
    generando = true
    await abrirManifiesto(salida, tipo)
    generando = false
  }
</script>

{#if info}
  <MarcoReporte titulo={info.titulo} descripcion={info.descripcion} listo={!!fila} vacio="Elige la salida para ver de cuál es el manifiesto.">
    <SalidaDelDia {salida} onelegir={(id, f) => ((salida = id), (fila = f))} />

    {#snippet resumen()}
      {@const s = fila!}
      <div class="flex flex-col gap-3">
        <div>
          <p class="letrero text-4xl leading-tight font-bold tabular-nums">{horaDe(s.fecha)}</p>
          <p class="font-medium text-balance">{s.ruta.nombre}</p>
        </div>
        <dl class="divide-y divide-linea border-y border-linea text-sm">
          <div class="flex justify-between gap-3 py-2"><dt class="text-tinta-2">Estado</dt><dd><EstadoSalida estado={s.estado} atrasada={s.atrasada} /></dd></div>
          <div class="flex justify-between gap-3 py-2"><dt class="text-tinta-2">Bus</dt><dd class="font-semibold">{s.bus?.codigo ?? 'Sin asignar'}</dd></div>
          {#if s.empresa}<div class="flex justify-between gap-3 py-2"><dt class="text-tinta-2">Empresa</dt><dd class="font-semibold">{s.empresa.nombre}</dd></div>{/if}
          <div class="flex justify-between gap-3 py-2"><dt class="text-tinta-2">Asientos vendidos</dt><dd class="font-semibold tabular-nums">{s.vendidos}{s.capacidad ? ` de ${s.capacidad}` : ''}</dd></div>
        </dl>
        {#if !s.vendidos}<p class="text-sm text-tinta-2">La salida no tiene boletos: el manifiesto saldrá vacío.</p>{/if}
      </div>
    {/snippet}

    {#snippet acciones()}
      <Boton variante="principal" icono="picture-as-pdf-outline" ocupado={generando} disabled={!salida} onclick={generar}>Abrir el manifiesto</Boton>
    {/snippet}
  </MarcoReporte>
{:else}
  <Pendiente />
{/if}
