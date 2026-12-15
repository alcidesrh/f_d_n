<script lang="ts">
  /**
   * Crear una configuración del listado (copia de la elegida) o cambiar el
   * nombre y los roles de la elegida. La por defecto no lleva roles; un rol
   * está en una sola configuración por entidad.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { rolesOcupados, type ConfigListadoDto, type RolOpcion } from '#lib/dominio/entidades/editorConfiguracion.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import ElegirVarios from '#lib/ui/ElegirVarios.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let {
    modo,
    actual,
    configuraciones,
    roles,
    onguardar,
    oncerrar,
  }: {
    modo: 'crear' | 'editar'
    actual: ConfigListadoDto | null
    configuraciones: ConfigListadoDto[]
    roles: RolOpcion[]
    onguardar: (datos: { nombre: string; roles: number[] }) => Promise<void>
    oncerrar: () => void
  } = $props()

  const editar = untrack(() => modo === 'editar')
  let nombre = $state(untrack(() => (editar ? (actual?.nombre ?? '') : '')))
  let elegidos = $state<number[]>(untrack(() => (editar ? [...(actual?.roles ?? [])] : [])))
  let guardando = $state(false)
  let error = $state('')
  const porDefecto = $derived(editar && Boolean(actual?.porDefecto))
  const ocupados = $derived(rolesOcupados(configuraciones, editar ? (actual?.id ?? null) : null))
  const opciones = $derived(roles.filter((r) => !ocupados.has(r.id)).map((r) => ({ id: r.id, nombre: r.descripcion ?? r.nombre, detalle: r.descripcion ? r.nombre : undefined })))
  const valido = $derived(nombre.trim() !== '' && (porDefecto || elegidos.length > 0))

  async function enviar(e: SubmitEvent) {
    e.preventDefault()
    if (!valido) return
    guardando = true
    error = ''
    try {
      await onguardar({ nombre: nombre.trim(), roles: porDefecto ? [] : elegidos })
      oncerrar()
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo={editar ? 'Nombre y roles' : 'Nueva configuración del listado'} ancho="md" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="listado-config" class="flex flex-col gap-4" onsubmit={enviar}>
    <Campo etiqueta="Nombre" para="lc-nombre">
      <!-- svelte-ignore a11y_autofocus -->
      <input id="lc-nombre" class={control} maxlength="120" autofocus bind:value={nombre} />
    </Campo>
    {#if porDefecto}
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Es la por defecto: la ven los usuarios sin un rol asociado a otra configuración, y no lleva roles.</p>
    {:else}
      <Campo etiqueta="Roles que la ven" para="lc-roles" ayuda="Un rol va en una sola configuración por entidad. Con roles en varias, al usuario le toca la primera de la lista.">
        <ElegirVarios id="lc-roles" {opciones} valor={elegidos} oncambio={(v) => (elegidos = v)} placeholder="Elige los roles" vacio="Todos los roles ya están en otra configuración." />
      </Campo>
      {#if ocupados.size}<p class="text-xs text-tinta-3">No aparecen {ocupados.size === 1 ? 'un rol que ya está' : `${ocupados.size} roles que ya están`} en otra configuración.</p>{/if}
    {/if}
    {#if !editar && actual}<p class="text-sm text-tinta-2">Copia las columnas y opciones de «{actual.nombre}».</p>{/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="listado-config" ocupado={guardando} disabled={!valido}>{editar ? 'Guardar' : 'Crear'}</Boton>
  {/snippet}
</Dialogo>
