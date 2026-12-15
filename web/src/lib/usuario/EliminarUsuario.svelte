<script lang="ts">
  /**
   * Borrar un usuario: primero muestra lo que depende de él (cada tabla, cuántos
   * registros y una muestra). Cada grupo se deja sin usuario o se elimina; por
   * omisión se desvincula cuando se puede, para no perder datos.
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { analizarEliminacion, eliminarUsuarios, nombreDeUsuario, numeroDeUsuario, type AccionDependencia, type GrupoDependencia, type UsuarioFila } from './api.ts'

  let { usuario, oncerrar, onlisto }: { usuario: UsuarioFila; oncerrar: () => void; onlisto: () => void } = $props()

  const ETIQUETAS: Record<AccionDependencia, string> = { desvincular: 'Dejar sin usuario', eliminar: 'Eliminar registros' }
  const id = $derived(Number(numeroDeUsuario(usuario)))
  const nombre = $derived(nombreDeUsuario(usuario) || String(usuario.username ?? ''))

  let grupos = $state.raw<GrupoDependencia[] | null>(null)
  let decisiones = $state<Record<string, AccionDependencia>>({})
  let error = $state('')
  let eliminando = $state(false)

  onMount(async () => {
    try {
      const r = await analizarEliminacion([id])
      decisiones = Object.fromEntries(r.grupos.map((g) => [g.tabla, g.acciones.includes('desvincular') ? 'desvincular' : 'eliminar']))
      grupos = r.grupos
    } catch (e) {
      error = textoDeError(e) || 'No se pudo revisar lo que depende del usuario.'
    }
  })

  async function eliminar() {
    eliminando = true
    try {
      await eliminarUsuarios([id], decisiones)
      avisos.exito('Usuario eliminado')
      onlisto()
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo eliminar el usuario.')
    } finally {
      eliminando = false
    }
  }
</script>

<Dialogo titulo="¿Eliminar este usuario?" ancho="lg" bind:abierto={() => true, (v) => !v && !eliminando && oncerrar()}>
  <div class="flex flex-col gap-4">
    <p class="text-sm text-tinta-2">Se elimina <strong class="text-tinta">{nombre}</strong>. No se puede deshacer.</p>
    {#if error}
      <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
    {:else if !grupos}
      <div class="h-32 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    {:else if !grupos.length}
      <p class="text-sm">Ningún registro depende de este usuario.</p>
    {:else}
      <p class="text-sm">Hay registros que apuntan a este usuario. Elija qué hacer con cada grupo.</p>
      <ul class="flex flex-col gap-3">
        {#each grupos as g (g.tabla)}
          <li class="flex flex-col gap-2 rounded-lg border border-linea p-3 {decisiones[g.tabla] === 'eliminar' ? 'border-rojo/40' : ''}">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p><span class="font-semibold">{g.entidad ?? g.tabla}</span> <span class="text-sm text-tinta-3 tabular-nums">{g.total} {g.total === 1 ? 'registro' : 'registros'}</span></p>
              {#if g.acciones.length > 1}
                <Segmentado etiqueta="Qué hacer con {g.entidad ?? g.tabla}" opciones={g.acciones.map((a) => ({ id: a, nombre: ETIQUETAS[a] }))} valor={decisiones[g.tabla]} onelegir={(a) => (decisiones[g.tabla] = a)} />
              {:else}
                <span class="text-sm text-tinta-2">{ETIQUETAS[g.acciones[0]]}</span>
              {/if}
            </div>
            <ul class="max-h-40 divide-y divide-linea overflow-y-auto text-sm text-tinta-2">
              {#each g.registros as r (r.id)}<li class="truncate py-1">{r.etiqueta}</li>{/each}
            </ul>
            {#if g.total > g.registros.length}<p class="text-xs text-tinta-3">y {g.total - g.registros.length} más</p>{/if}
            {#if decisiones[g.tabla] === 'eliminar'}<p class="text-sm font-medium text-rojo">Estos registros se eliminan para siempre.</p>{/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar} disabled={eliminando}>Cancelar</Boton>
    <Boton variante="peligro" icono="delete-outline" ocupado={eliminando} disabled={!grupos} onclick={eliminar}>Eliminar usuario</Boton>
  {/snippet}
</Dialogo>
