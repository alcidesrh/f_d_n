<script lang="ts">
  /**
   * Registrar un cambio en un almacén: una entrada (lo comprado, con su costo
   * y su factura), una salida (lo que se gastó), un envío a otro almacén de la
   * empresa (queda en camino hasta que lo reciben) o un conteo (lo que hay de
   * verdad; se anota la diferencia). Lo que se ofrece sale de lo que puede en
   * ese almacén; el backend vuelve a decidirlo.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { borradorVacio, cantidad, conSigno, faltaParaRegistrar, quetzales, REGISTRABLES, registroDe, tiposPermitidos } from '#lib/dominio/inventario/reglas.ts'
  import type { Almacen, ArticuloBreve, Existencia, Movimiento, PuedeEnAlmacen, TipoRegistrable } from '#lib/dominio/inventario/tipos.ts'
  import SelectorRelacion from '#lib/entidades/SelectorRelacion.svelte'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { fetchDestinos, registrar } from './api.ts'

  let { almacen, articulos, existencias, inicial = null, oncerrar, onregistrado }: {
    almacen: Almacen & { puede: PuedeEnAlmacen }
    articulos: ArticuloBreve[]
    existencias: Existencia[]
    inicial?: { tipo?: TipoRegistrable; articulo?: number } | null
    oncerrar: () => void
    onregistrado: (m: Movimiento) => void
  } = $props()

  const PISTAS: Record<TipoRegistrable, string> = {
    entrada: 'Compra local, donación…',
    salida: 'Se instaló en el bus 120, se gastó en taquilla…',
    envio: 'Para la avería del bus 120…',
    ajuste: 'Conteo de fin de mes, merma, rotura…',
  }

  const permitidos = $derived(tiposPermitidos(almacen.puede, almacen.activo))
  const opciones = $derived(permitidos.map((id) => ({ id, nombre: REGISTRABLES[id].etiqueta })))

  let b = $state(
    untrack(() => {
      const tipo = inicial?.tipo && permitidos.includes(inicial.tipo) ? inicial.tipo : (permitidos[0] ?? 'salida')
      return borradorVacio(tipo, inicial?.articulo ?? null)
    }),
  )
  let intentado = $state(false)
  let enviando = $state(false)
  let destinos = $state<Almacen[] | null>(null)

  const opcionesArticulo = $derived(articulos.map((a) => ({ valor: String(a.id), etiqueta: `${a.nombre} (${a.codigo})` })))
  const actual = $derived(existencias.find((e) => e.articulo.id === b.articulo) ?? null)
  const unidad = $derived(articulos.find((a) => a.id === b.articulo)?.unidad ?? actual?.articulo.unidad ?? '')
  const falta = $derived(faltaParaRegistrar(b))
  const diferencia = $derived.by(() => {
    const contado = Number(b.cantidad.replace(/,/g, ''))
    if (b.cantidad.trim() === '' || !Number.isFinite(contado)) return null
    return Math.round((contado - Number(actual?.cantidad ?? 0)) * 100) / 100
  })

  // Los destinos de un envío, la primera vez que se eligen.
  $effect(() => {
    if (b.tipo !== 'envio' || destinos !== null) return
    untrack(() => {
      destinos = []
      fetchDestinos(almacen.id)
        .then((d) => (destinos = d))
        .catch((e) => {
          destinos = null
          avisos.error(textoDeError(e))
        })
    })
  })

  async function enviar() {
    intentado = true
    if (falta) return
    enviando = true
    try {
      const m = await registrar(registroDe(almacen.id, b))
      avisos.exito(`${m.etiqueta} registrada: quedan ${cantidad(m.saldo)} ${m.articulo.unidad} de «${m.articulo.nombre}».`)
      onregistrado(m)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Registrar en {almacen.nombre}" descripcion={REGISTRABLES[b.tipo].ayuda} bind:abierto={() => true, (x) => !x && !enviando && oncerrar()}>
  <div class="flex flex-col gap-4">
    {#if opciones.length > 1}
      <Segmentado etiqueta="Qué se registra" {opciones} valor={b.tipo} onelegir={(t) => (b.tipo = t)} class="self-start" />
    {/if}
    <Campo etiqueta="Artículo" para="inv-articulo" ayuda={actual ? `Hay ${cantidad(actual.cantidad)} ${unidad} a ${quetzales(actual.costoPromedio, true)} c/u.` : undefined}>
      <SelectorRelacion id="inv-articulo" opciones={opcionesArticulo} valor={b.articulo === null ? null : String(b.articulo)} onelegir={(v) => (b.articulo = typeof v === 'string' && v ? Number(v) : null)} placeholder="Elige el artículo" limpiable={false} />
    </Campo>
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <Campo etiqueta="{b.tipo === 'ajuste' ? 'Lo contado' : 'Cantidad'}{unidad ? ` (${unidad})` : ''}" para="inv-cantidad">
        <input id="inv-cantidad" class="{control} tabular-nums" inputmode="decimal" autocomplete="off" bind:value={b.cantidad} />
      </Campo>
      {#if b.tipo === 'entrada'}
        <Campo etiqueta="Costo por unidad (Q)" para="inv-costo">
          <input id="inv-costo" class="{control} tabular-nums" inputmode="decimal" autocomplete="off" bind:value={b.costo} />
        </Campo>
      {:else if b.tipo === 'envio'}
        <Campo etiqueta="A dónde" para="inv-destino" ayuda={destinos?.length === 0 ? 'No hay otro almacén activo de la empresa.' : undefined}>
          <select id="inv-destino" class={seleccion} disabled={!destinos?.length} value={b.destino === null ? '' : String(b.destino)} onchange={(e) => (b.destino = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
            <option value="">{destinos === null || destinos.length ? 'Elige el almacén' : 'Sin destinos'}</option>
            {#each destinos ?? [] as d (d.id)}<option value={String(d.id)}>{d.nombre}</option>{/each}
          </select>
        </Campo>
      {/if}
    </div>
    {#if b.tipo === 'ajuste' && diferencia !== null}
      <p class="text-sm">Diferencia con el sistema: <span class="font-semibold tabular-nums">{conSigno(String(diferencia))} {unidad}</span></p>
    {/if}
    {#if b.tipo !== 'ajuste'}
      <Campo etiqueta={b.tipo === 'entrada' ? 'Factura (opcional)' : 'Documento o guía (opcional)'} para="inv-doc">
        <input id="inv-doc" class={control} maxlength="80" bind:value={b.documento} />
      </Campo>
    {/if}
    <Campo etiqueta={b.tipo === 'ajuste' ? 'Por qué' : 'Motivo (opcional)'} para="inv-motivo">
      <textarea id="inv-motivo" class="{control} h-auto min-h-20 py-2" rows="2" maxlength="500" placeholder={PISTAS[b.tipo]} bind:value={b.motivo}></textarea>
    </Campo>
    {#if intentado && falta}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{falta}</p>{/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" ocupado={enviando} onclick={enviar}>Registrar</Boton>
  {/snippet}
</Dialogo>
