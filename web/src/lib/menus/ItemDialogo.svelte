<script lang="ts">
  /**
   * Crear o editar un ítem navegable: texto, ícono y destino. El destino es
   * una pantalla, un enlace escrito a mano (`/salidas/chequeo`) o nada: el
   * ítem solo agrupa a sus hijos. Las pantallas con parámetros no se ofrecen,
   * porque el ítem no guarda valores de parámetros.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { borradorPayload, borradorValido, enlaceValido, rutasNavegables, tipoDe, type BorradorItem, type RutaDto, type TipoDestino } from '#lib/dominio/menus/editor.ts'
  import { pantalla } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import ElegirIcono from '#lib/ui/ElegirIcono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let { inicial, rutas, onguardar, oncerrar }: { inicial: BorradorItem; rutas: RutaDto[]; onguardar: (b: BorradorItem) => Promise<void>; oncerrar: () => void } = $props()

  let b = $state<BorradorItem>(untrack(() => ({ ...inicial })))
  let tipo = $state<TipoDestino>(untrack(() => tipoDe(inicial)))
  let guardando = $state(false)
  let error = $state('')
  const opciones = $derived(rutasNavegables(rutas).map((r) => ({ id: r.id, texto: `${pantalla(r.vueRouteName!)?.titulo ?? r.nombre}: ${r.path ?? ''}`, falta: !pantalla(r.vueRouteName!) })))
  const valido = $derived(borradorValido(b, tipo))
  const enlaceMal = $derived(tipo === 'enlace' && !!b.path && !enlaceValido(b.path))

  async function enviar(e: SubmitEvent) {
    e.preventDefault()
    if (!valido) return
    guardando = true
    error = ''
    try {
      await onguardar(borradorPayload(b, tipo))
      oncerrar()
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo={b.id ? 'Editar ítem' : 'Nuevo ítem del menú'} ancho="lg" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="item-menu" class="flex flex-col gap-4" onsubmit={enviar}>
    <div class="grid gap-4 sm:grid-cols-2">
      <Campo etiqueta="Texto" para="item-nombre">
        <!-- svelte-ignore a11y_autofocus -->
        <input id="item-nombre" class={control} maxlength="255" required autofocus bind:value={b.nombre} />
      </Campo>
      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-medium">Lleva a</span>
        <Segmentado etiqueta="Lleva a" opciones={[{ id: 'ruta', nombre: 'Pantalla' }, { id: 'enlace', nombre: 'Enlace' }, { id: 'grupo', nombre: 'Solo agrupa' }]} valor={tipo} onelegir={(t) => (tipo = t as TipoDestino)} />
      </div>
    </div>
    {#if tipo === 'ruta'}
      <Campo etiqueta="Pantalla" para="item-ruta">
        <select id="item-ruta" class={seleccion} bind:value={b.route}>
          <option value={null} disabled>Elige la pantalla</option>
          {#each opciones as o (o.id)}<option value={o.id}>{o.texto}{o.falta ? ' (no existe en esta versión)' : ''}</option>{/each}
        </select>
      </Campo>
    {:else if tipo === 'enlace'}
      <Campo etiqueta="Enlace" para="item-enlace" ayuda="Empieza con «/» y no lleva espacios. La pantalla pide su capacidad como cualquier otra." error={enlaceMal ? 'No es un enlace válido.' : undefined}>
        <input id="item-enlace" class="{control} font-mono" maxlength="255" placeholder="/salidas/chequeo" aria-invalid={enlaceMal} bind:value={() => b.path ?? '', (v) => (b.path = v)} />
      </Campo>
    {:else}
      <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">No navega: despliega a sus hijos.</p>
    {/if}
    <Campo etiqueta="Ícono" para="item-icono" ayuda="Opcional">
      <ElegirIcono id="item-icono" valor={b.icon} oncambio={(i) => (b.icon = i)} />
    </Campo>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="item-menu" ocupado={guardando} disabled={!valido}>Guardar</Boton>
  {/snippet}
</Dialogo>
