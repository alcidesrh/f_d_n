<script lang="ts">
  /**
   * Registrar depósito de agencia. Al registrar, el formulario queda vacío
   * para el siguiente y la lista de lo registrado en esta visita lleva al
   * depósito en el listado, donde se acredita.
   */
  import { HttpError } from '#lib/api/http.ts'
  import DepositoFormulario from '#lib/agencia/DepositoFormulario.svelte'
  import { fetchOpcionesDepositos } from '#lib/agencia/api.ts'
  import type { DepositoFila, OpcionesDepositos } from '#lib/dominio/agencia/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'

  let opciones = $state.raw<OpcionesDepositos | null>(null)
  let error = $state('')
  let recientes = $state.raw<DepositoFila[]>([])

  $effect(() => {
    fetchOpcionesDepositos().then(
      (o) => (opciones = o),
      (e) => (error = e instanceof HttpError && e.status === 403 ? 'Tu usuario no puede registrar depósitos de agencia.' : 'No se pudieron cargar las agencias.'),
    )
  })

  function registrado(d: DepositoFila) {
    avisos.exito(`Depósito con boleta ${d.numeroBoleta} registrado.`)
    recientes = [d, ...recientes].slice(0, 10)
  }
</script>

<svelte:head><title>Registrar depósito de agencia · Fuentes del Norte</title></svelte:head>

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header>
    <h1 class="letrero text-3xl font-bold">Registrar depósito de agencia</h1>
    <p class="max-w-prose text-sm text-tinta-2">El depósito queda registrado; el saldo de la agencia cambia cuando alguien lo acredita en Depósitos de agencia.</p>
  </header>

  <div class="grid grid-cols-1 items-start gap-5 @3xl:grid-cols-[minmax(0,1fr)_18rem]">
    <section class="rounded-lg border border-linea bg-papel p-4 @3xl:p-5" aria-label="El depósito">
      {#if opciones}
        <DepositoFormulario {opciones} onregistrado={registrado} />
      {:else if error}
        <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
      {:else}
        <div class="h-72 animate-pulse rounded-md bg-realce"></div>
      {/if}
    </section>

    <aside class="flex flex-col gap-3" aria-labelledby="rd-recientes">
      <h2 id="rd-recientes" class="text-sm font-semibold text-tinta-2">Registrados ahora</h2>
      {#if !recientes.length}
        <p class="text-sm text-tinta-3">Aquí aparecen los que registres en esta visita.</p>
      {:else}
        <ul class="flex flex-col gap-2">
          {#each recientes as d (d.id)}
            <li>
              <a class="flex flex-col rounded-md border border-linea bg-papel px-3 py-2.5 hover:bg-realce" href={enlace('agencia-depositos', {}, { id: String(d.id) }) ?? undefined}>
                <span class="flex items-baseline justify-between gap-2">
                  <span class="truncate font-medium">{d.agencia.nombre}</span>
                  <span class="letrero font-bold tabular-nums">{d.importe.texto}</span>
                </span>
                <span class="text-xs text-tinta-3">Boleta {d.numeroBoleta}, número {d.id}</span>
              </a>
            </li>
          {/each}
        </ul>
      {/if}
    </aside>
  </div>
</div>
