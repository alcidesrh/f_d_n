<script lang="ts">
  /**
   * La estación de trabajo: dónde está la taquilla. Si sus permisos dependen de
   * la estación y no tiene una, se le pide al entrar y no se puede cerrar.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const obligatorio = $derived(acceso.debeElegirEstacion)
  let abierto = $derived(acceso.eligiendoEstacion || obligatorio)
  let filtro = $state('')
  let guardando = $state<number | null>(null)

  const normal = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  const lista = $derived(
    acceso.estaciones.filter((e) => !filtro || normal(`${e.nombre} ${e.alias ?? ''} ${e.departamento ?? ''}`).includes(normal(filtro))),
  )

  async function elegir(id: number) {
    guardando = id
    try {
      await acceso.elegirEstacion(id)
      acceso.eligiendoEstacion = false
      avisos.exito(`Trabajas en ${acceso.estacionTrabajo?.nombre ?? 'la estación elegida'}.`)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      guardando = null
    }
  }

  function alCambiar(v: boolean) {
    if (!v && !obligatorio) acceso.eligiendoEstacion = false
  }
</script>

<Dialogo
  bind:abierto={() => abierto, alCambiar}
  titulo="¿En qué estación trabajas?"
  descripcion={obligatorio ? 'Tus permisos dependen de la estación. Elige una para continuar.' : 'Las ventas y las encomiendas se registran en esta estación.'}
  cerrable={!obligatorio}
  ancho="sm">
  {#if acceso.estaciones.length > 8}
    <input class="{control} mb-3" placeholder="Buscar estación" bind:value={filtro} aria-label="Buscar estación" />
  {/if}
  <ul class="-mx-2 flex flex-col">
    {#each lista as e (e.id)}
      {@const actual = acceso.estacionTrabajo?.id === e.id}
      <li>
        <button
          class="flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left hover:bg-realce disabled:opacity-60"
          disabled={guardando !== null}
          onclick={() => elegir(e.id)}>
          <span class="grid size-8 place-items-center rounded bg-realce text-xs font-semibold text-tinta-2">{e.alias ?? e.nombre.slice(0, 3).toUpperCase()}</span>
          <span class="flex-1">
            <span class="block">{e.nombre}</span>
            {#if e.departamento}<span class="block text-sm text-tinta-3">{e.departamento}</span>{/if}
          </span>
          {#if guardando === e.id}
            <span class="size-4 animate-spin rounded-full border-2 border-jade border-r-transparent"></span>
          {:else if actual}
            <Icono nombre="check" class="text-jade" />
          {/if}
        </button>
      </li>
    {:else}
      <li class="px-2 py-4 text-tinta-2">Ninguna estación coincide.</li>
    {/each}
  </ul>
</Dialogo>
