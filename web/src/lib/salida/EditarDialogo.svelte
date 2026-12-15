<script lang="ts">
  /**
   * Editar una salida programada: la ruta, el bus (primero la distribución de
   * asientos) y la fecha y hora. Con asientos vendidos solo se cambia el bus,
   * por otro con la misma distribución: los boletos pasan al mismo número.
   * Para otra distribución está el traslado de boletos. Con «Propagar
   * cambios», las futuras idénticas toman la ruta y el bus y se corren lo
   * mismo que esta.
   */
  import { untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { textoDeError } from '#lib/api/http.ts'
  import { busesPara, etiquetaCroquis } from '#lib/dominio/salida/buses.ts'
  import { aFechaHora, corrimiento } from '#lib/dominio/salida/filtro.ts'
  import type { BusOpcion, CambioSalida, OpcionesSalidas, ResultadoOperacion, SalidaFila } from '#lib/dominio/salida/types.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { editarSalida } from './api.ts'
  import Propagacion from './Propagacion.svelte'
  import RutaSelect from './RutaSelect.svelte'

  let { salida, opciones, onhecho, oncerrar }: { salida: SalidaFila; opciones: OpcionesSalidas; onhecho: (r: ResultadoOperacion) => void; oncerrar: () => void } = $props()

  // El formulario parte de la salida tal como llegó al abrir el diálogo.
  const inicial = untrack(() => salida)
  const original = aFechaHora(new Date(inicial.fecha))
  let rutaId = $state<number | null>(inicial.ruta.id)
  let busId = $state<number | null>(inicial.bus?.id ?? null)
  let croquisId = $state<number | null>(inicial.bus?.croquisId ?? null)
  let fecha = $state(original)
  let propagar = $state(false)
  let guardando = $state(false)
  let error = $state('')

  const empresas = $derived(new Map(opciones.empresas.map((e) => [e.id, e.nombre])))
  const busDe = (id: number | null) => opciones.buses.find((b) => b.id === id) ?? null
  const etiquetaBus = (b: BusOpcion) => [b.codigo, b.matricula, b.empresaId ? empresas.get(b.empresaId) : null].filter(Boolean).join(', ')
  const buses = $derived(busesPara(opciones.buses, { croquisId }, busId))
  const bus = $derived(busDe(busId))
  const traslado = $derived(enlace('salida-traslado', { id: salida.id }))

  function elegirCroquis(id: number | null) {
    croquisId = id
    if (busId && busDe(busId)?.croquisId !== id) busId = null
  }
  function elegirBus(id: number | null) {
    busId = id
    const b = busDe(id)
    if (b?.croquisId) croquisId = b.croquisId
  }

  const cambio = $derived.by<CambioSalida | null>(() => {
    if (!fecha) return null
    const c: CambioSalida = { propagar }
    if (rutaId && rutaId !== salida.ruta.id) c.rutaId = rutaId
    if (busId && busId !== salida.bus?.id) c.busId = busId
    if (fecha !== original) c.fecha = fecha
    return Object.keys(c).length > 1 ? c : null
  })
  const ayudaPropagar = $derived.by(() => {
    const corre = fecha ? corrimiento(new Date(salida.fecha), new Date(fecha)) : null
    return corre ? `Las idénticas toman la ruta y el bus nuevos y se corren igual: ${corre}.` : 'Las idénticas toman la ruta y el bus nuevos; su fecha no cambia.'
  })

  async function guardar() {
    if (!cambio) return
    guardando = true
    error = ''
    try {
      onhecho(await editarSalida(salida.id, cambio))
    } catch (e) {
      error = textoDeError(e)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo="Editar la salida" descripcion="{salida.ruta.nombre}, salida {salida.id}" ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <form id="editar-salida" class="flex flex-col gap-4" onsubmit={(e) => (e.preventDefault(), void guardar())}>
    <Campo etiqueta="Ruta" para="ed-ruta" ayuda={salida.vendidos ? 'Con asientos vendidos o apartados la ruta no cambia.' : undefined}>
      <RutaSelect id="ed-ruta" valor={rutaId} inicial={salida.ruta} deshabilitado={salida.vendidos > 0} onelegir={(r) => (rutaId = r.id)} />
    </Campo>
    <div class="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Distribución de asientos" para="ed-croquis">
        
          <select id="ed-croquis" class={seleccion} disabled={salida.vendidos > 0 && croquisId !== null} value={croquisId ?? ''} onchange={(e) => elegirCroquis(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">Cualquiera</option>
            {#each opciones.croquis as m (m.id)}<option value={m.id}>{etiquetaCroquis(m)} ({m.buses} {m.buses === 1 ? 'bus' : 'buses'})</option>{/each}
          </select>
      </Campo>
      <Campo etiqueta="Bus" para="ed-bus">
        
          <select id="ed-bus" class={seleccion} value={busId ?? ''} onchange={(e) => elegirBus(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="" disabled>{buses.length ? 'Elegir el bus' : 'Ningún bus con esta distribución'}</option>
            {#each buses as b (b.id)}<option value={b.id}>{etiquetaBus(b)}{b.mantenimiento === 'vencido' ? ' (mantenimiento vencido)' : ''}</option>{/each}
          </select>
      </Campo>
    </div>
    {#if bus?.mantenimiento === 'vencido'}
      <p class="flex items-center gap-2 text-sm text-ambar" role="status"><Icono nombre="build-outline" tam={18} />Este bus tiene el mantenimiento vencido. Se puede asignar igual.</p>
    {/if}
    <p class="text-sm text-tinta-3">
      {salida.vendidos ? `Tiene ${salida.vendidos} ${salida.vendidos === 1 ? 'asiento vendido o apartado' : 'asientos vendidos o apartados'}: con un bus de la misma distribución pasan al mismo número.` : 'Sin asientos vendidos, el bus cambia libremente.'}
      {#if salida.vendidos && traslado}<button type="button" class="text-jade underline underline-offset-2" onclick={() => (oncerrar(), void goto(traslado))}>Usar un bus con otra distribución</button>{/if}
    </p>
    <Campo etiqueta="Fecha y hora" para="ed-fecha">
      <input id="ed-fecha" type="datetime-local" step="300" class={control} bind:value={fecha} required />
    </Campo>
    <Propagacion salidaId={salida.id} verbo="cambiará" etiqueta="Propagar los cambios" bind:propagar />
    {#if propagar}<p class="-mt-2 text-sm text-tinta-3">{ayudaPropagar}</p>{/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" type="submit" form="editar-salida" ocupado={guardando} disabled={!cambio}>Guardar los cambios</Boton>
  {/snippet}
</Dialogo>
