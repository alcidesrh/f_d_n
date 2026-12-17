<script lang="ts">
  /**
   * Registrar depósito desde la app de agencias: el mismo formulario de la
   * oficina, con la agencia del usuario ya puesta. El saldo cambia cuando la
   * oficina acredita el depósito.
   */
  import { HttpError } from '#lib/api/http.ts'
  import DepositoFormulario from '#lib/agencia/DepositoFormulario.svelte'
  import { fetchOpcionesDepositos } from '#lib/agencia/api.ts'
  import { etiquetaEstadoDeposito } from '#lib/dominio/agencia/depositos.ts'
  import type { DepositoFila, OpcionesDepositos } from '#lib/dominio/agencia/types.ts'
  import { fecha } from '#lib/dominio/venta/modelo.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let opciones = $state.raw<OpcionesDepositos | null>(null)
  let error = $state('')
  let recientes = $state.raw<DepositoFila[]>([])

  $effect(() => {
    fetchOpcionesDepositos().then(
      (o) => (opciones = o),
      (e) => (error = e instanceof HttpError && e.status === 403 ? 'Tu usuario no puede registrar depósitos.' : 'No se pudo abrir el formulario.'),
    )
  })

  function registrado(d: DepositoFila) {
    avisos.exito(`Depósito con boleta ${d.numeroBoleta} registrado.`)
    recientes = [d, ...recientes].slice(0, 5)
  }
</script>

<div class="flex flex-col gap-4">
  <p class="flex items-start gap-2 text-sm text-tinta-2">
    <Icono nombre="info-outline" tam={18} class="mt-0.5 shrink-0 text-tinta-3" />El saldo cambia cuando la oficina acredita el depósito.
  </p>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if opciones}
    <section class="rounded-lg border border-linea bg-papel p-4" aria-label="El depósito">
      <DepositoFormulario {opciones} onregistrado={registrado} />
    </section>
  {:else}
    <div class="h-80 animate-pulse rounded-lg bg-realce"></div>
  {/if}

  {#if recientes.length}
    <section class="flex flex-col gap-2" aria-labelledby="ag-recientes">
      <h2 id="ag-recientes" class="text-sm font-semibold text-tinta-2">Registrados ahora</h2>
      <ul class="divide-y divide-linea overflow-hidden rounded-lg border border-linea bg-papel">
        {#each recientes as d (d.id)}
          <li class="flex items-center justify-between gap-3 px-4 py-2.5">
            <span class="flex flex-col">
              <span class="text-sm font-medium">Boleta {d.numeroBoleta}</span>
              <span class="text-xs text-tinta-3">{fecha(d.fecha)}, {etiquetaEstadoDeposito(d.estado).etiqueta.toLowerCase()}</span>
            </span>
            <span class="font-semibold tabular-nums">{d.importe.texto}</span>
          </li>
        {/each}
      </ul>
    </section>
  {/if}
</div>
