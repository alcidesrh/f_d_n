<script lang="ts">
  /**
   * Otorgar o modificar una asignación: un rol sobre un alcance (empresas ×
   * estaciones; «todas» incluye las que se den de alta después) y, si es
   * temporal, una vigencia. A un usuario de agencia el alcance no se elige:
   * es su agencia. El backend rechaza lo que quien otorga no tiene ahí, y su
   * mensaje se muestra tal cual.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import * as api from '#lib/acceso/api.ts'
  import type { AccesosUsuario, Asignacion, CatalogoAcceso, Rol } from '#lib/dominio/acceso/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import ElegirVarios from '#lib/ui/ElegirVarios.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let {
    usuarioId,
    agencia,
    roles,
    catalogo,
    asignacion = null,
    onguardado,
    oncerrar,
  }: {
    usuarioId: number
    agencia: string | null
    roles: Rol[]
    catalogo: CatalogoAcceso
    asignacion?: Asignacion | null
    onguardado: (accesos: AccesosUsuario) => void
    oncerrar: () => void
  } = $props()

  const inicial = untrack(() => asignacion)
  let rol = $state<number | null>(inicial?.rol.id ?? null)
  let todasEmpresas = $state(inicial ? inicial.empresas === null : false)
  let empresas = $state<number[]>(inicial?.empresas?.map((e) => e.id) ?? [])
  let todasEstaciones = $state(inicial ? inicial.estaciones === null : false)
  let estaciones = $state<number[]>(inicial?.estaciones?.map((e) => e.id) ?? [])
  let desde = $state(inicial?.desde ?? '')
  let hasta = $state(inicial?.hasta ?? '')
  let motivo = $state(inicial?.motivo ?? '')
  let guardando = $state(false)
  let error = $state('')

  const porCodigo = $derived(new Map(catalogo.capacidades.map((c) => [c.codigo, c])))
  const rolElegido = $derived(roles.find((r) => r.id === rol) ?? null)
  const usaEstacion = $derived(rolElegido?.sistema || (rolElegido?.capacidades ?? []).some((c) => porCodigo.get(c)?.dimensiones.includes('estacion')))
  // Las activas y las ya asignadas, para poder quitarlas.
  const opcionesEmpresas = $derived(catalogo.empresas.filter((e) => e.activo !== false || empresas.includes(e.id)).map((e) => ({ id: e.id, nombre: e.nombre })))
  const opcionesEstaciones = $derived(catalogo.estaciones.filter((e) => e.activo !== false || estaciones.includes(e.id)).map((e) => ({ id: e.id, nombre: e.nombre, detalle: e.departamento ?? undefined })))
  const rolesOrdenados = $derived([...roles].sort((a, b) => (a.descripcion || a.nombre).localeCompare(b.descripcion || b.nombre)))

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    error = ''
    if (!rol) return
    if (!agencia && ((!todasEmpresas && !empresas.length) || (!todasEstaciones && !estaciones.length))) {
      error = 'Elige al menos una empresa y una estación, o marca «todas».'
      return
    }
    if (desde && hasta && hasta < desde) {
      error = 'La vigencia termina antes de empezar.'
      return
    }
    const payload = {
      rol,
      empresas: agencia || todasEmpresas ? null : empresas,
      estaciones: agencia || todasEstaciones ? null : estaciones,
      desde: desde || null,
      hasta: hasta || null,
      motivo: motivo.trim() || null,
    }
    guardando = true
    try {
      const r = asignacion ? await api.modificar(asignacion.id, payload) : await api.otorgar(usuarioId, payload)
      avisos.exito(asignacion ? 'Asignación guardada.' : 'Rol otorgado.')
      onguardado(r)
      oncerrar()
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo={asignacion ? 'Modificar asignación' : 'Otorgar rol'} ancho="md" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="asignacion" class="flex flex-col gap-4" onsubmit={guardar}>
    <Campo etiqueta="Rol" para="asig-rol">
      <select id="asig-rol" class={seleccion} bind:value={rol} required>
        <option value={null} disabled>Elige el rol</option>
        {#each rolesOrdenados as r (r.id)}
          <option value={r.id}>{r.descripcion || r.nombre} ({r.sistema ? 'todo' : `${r.capacidades.length} capacidades`})</option>
        {/each}
      </select>
    </Campo>

    {#if agencia}
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Es usuario de la agencia <strong class="text-tinta">{agencia}</strong>: el rol rige en su agencia y en las empresas que esta vende.</p>
    {:else}
      <fieldset class="flex flex-col gap-2 rounded-lg border border-linea p-3">
        <legend class="px-1 text-sm font-medium">Empresas</legend>
        <Interruptor activo={todasEmpresas} oncambio={(v) => (todasEmpresas = v)}>Todas, también las que se agreguen</Interruptor>
        {#if !todasEmpresas}
          <ElegirVarios id="asig-empresas" opciones={opcionesEmpresas} valor={empresas} oncambio={(v) => (empresas = v)} placeholder="Elige las empresas" />
        {/if}
      </fieldset>
      <fieldset class="flex flex-col gap-2 rounded-lg border border-linea p-3">
        <legend class="px-1 text-sm font-medium">Estaciones</legend>
        <Interruptor activo={todasEstaciones} oncambio={(v) => (todasEstaciones = v)}>Todas (oficina)</Interruptor>
        {#if !todasEstaciones}
          <ElegirVarios id="asig-estaciones" opciones={opcionesEstaciones} valor={estaciones} oncambio={(v) => (estaciones = v)} placeholder="Elige las estaciones" />
        {/if}
        {#if rolElegido}
          <p class="text-xs text-tinta-3">{usaEstacion ? 'Vende, chequea o recibe solo desde esas estaciones (su estación de trabajo).' : 'Las capacidades de este rol no dependen de la estación: elegirlas solo acota sus listados.'}</p>
        {/if}
      </fieldset>
    {/if}

    <div class="grid gap-3 sm:grid-cols-2">
      <Campo etiqueta="Desde" para="asig-desde" ayuda="Opcional">
        <input id="asig-desde" type="date" class={control} bind:value={desde} />
      </Campo>
      <Campo etiqueta="Hasta" para="asig-hasta" ayuda="Opcional, incluye ese día">
        <input id="asig-hasta" type="date" class={control} bind:value={hasta} min={desde || undefined} />
      </Campo>
    </div>
    <Campo etiqueta="Motivo" para="asig-motivo">
      <textarea id="asig-motivo" class="{control} min-h-16" rows="2" bind:value={motivo} placeholder="Por qué se otorga: suplencia, cambio de puesto…"></textarea>
    </Campo>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="asignacion" ocupado={guardando} disabled={!rol}>{asignacion ? 'Guardar' : 'Otorgar'}</Boton>
  {/snippet}
</Dialogo>
