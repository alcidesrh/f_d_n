<script lang="ts">
  /**
   * Elegir registros del sistema para compartirlos en un mensaje: el tipo (los
   * que el backend deja compartir a este usuario), una búsqueda por nombre o
   * por número y los elegidos, que se pueden quitar antes de adjuntar.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { HABITUALES, tipoTarjeta } from '#lib/dominio/chat/tarjetas.ts'
  import type { Recurso, Registro } from '#lib/dominio/chat/tipos.ts'
  import { buscarOpciones, type Opcion } from '#lib/entidades/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { chat } from './estado.svelte.ts'

  const MAX = 20

  let { inicial = [], onadjuntar, oncerrar }: { inicial?: Registro[]; onadjuntar: (r: Registro[]) => void; oncerrar: () => void } = $props()

  let recursos = $state.raw<Recurso[]>([])
  let tipo = $state<string | null>(null)
  let buscar = $state('')
  let resultados = $state.raw<Opcion[]>([])
  let cargando = $state(false)
  let error = $state('')
  let elegidos = $state<Registro[]>(untrack(() => [...inicial]))
  let pedido = 0

  const orden = (t: string) => HABITUALES.indexOf(t)
  const ordenados = $derived(
    [...recursos].sort((a, b) => {
      const oa = orden(a.tipo)
      const ob = orden(b.tipo)
      if (oa >= 0 || ob >= 0) return (oa < 0 ? 99 : oa) - (ob < 0 ? 99 : ob)
      return tipoTarjeta(a.tipo).nombre.localeCompare(tipoTarjeta(b.tipo).nombre)
    }),
  )

  $effect(() => {
    chat.cargarRecursos().then(
      (r) => {
        recursos = r
        tipo ??= ordenados[0]?.tipo ?? null
      },
      (e) => (error = textoDeError(e)),
    )
  })

  $effect(() => {
    const t = tipo
    const q = buscar.trim()
    if (!t) return
    const n = ++pedido
    cargando = true
    error = ''
    const espera = setTimeout(() => {
      const porNumero = /^\d+$/.test(q)
      buscarOpciones(t, porNumero ? { ids: [q] } : { buscar: q || undefined, limite: 20 })
        .then(
          (ops) => n === pedido && (resultados = ops),
          (e) => n === pedido && ((resultados = []), (error = textoDeError(e))),
        )
        .finally(() => n === pedido && (cargando = false))
    }, q ? 300 : 0)
    return () => clearTimeout(espera)
  })

  const esta = (t: string, id: number) => elegidos.some((r) => r.tipo === t && r.id === id)
  function alternar(o: Opcion) {
    if (!tipo) return
    const id = Number(o.valor)
    if (esta(tipo, id)) elegidos = elegidos.filter((r) => !(r.tipo === tipo && r.id === id))
    else if (elegidos.length < MAX) elegidos = [...elegidos, { tipo, id, etiqueta: o.etiqueta }]
  }
</script>

<Dialogo titulo="Compartir registros" descripcion="Quien lo reciba verá cada registro con sus propios permisos." ancho="lg" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-3">
    <div class="flex flex-col gap-2 sm:flex-row">
      <label class="sr-only" for="adj-tipo">Tipo de registro</label>
      <select id="adj-tipo" class="{control} sm:w-52" bind:value={tipo} disabled={!recursos.length}>
        {#each ordenados as r (r.tipo)}<option value={r.tipo}>{tipoTarjeta(r.tipo).nombre}</option>{/each}
      </select>
      <label class="sr-only" for="adj-buscar">Buscar</label>
      <input id="adj-buscar" class="{control} min-w-0 flex-1" type="search" placeholder="Busca por nombre o escribe el número" bind:value={buscar} />
    </div>

    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

    <ul class="flex max-h-72 min-h-32 flex-col overflow-y-auto rounded-md border border-linea" aria-busy={cargando}>
      {#each resultados as o (o.valor)}
        {@const marcado = tipo !== null && esta(tipo, Number(o.valor))}
        <li>
          <button type="button" class="flex w-full items-center gap-3 border-b border-linea px-3 py-2.5 text-left text-sm last:border-0 hover:bg-realce" aria-pressed={marcado} onclick={() => alternar(o)}>
            <Icono nombre={marcado ? 'check-box' : 'check-box-outline-blank-outline'} class={marcado ? 'text-jade' : 'text-tinta-3'} />
            <span class="min-w-0 flex-1 truncate">{o.etiqueta}</span>
            <span class="text-xs text-tinta-3 tabular-nums">#{o.valor}</span>
          </button>
        </li>
      {:else}
        <li class="grid flex-1 place-items-center p-6 text-sm text-tinta-3">{cargando ? 'Buscando…' : buscar ? 'Nada coincide con la búsqueda.' : 'No hay registros de este tipo.'}</li>
      {/each}
    </ul>

    {#if elegidos.length}
      <div class="flex flex-wrap gap-1.5">
        {#each elegidos as r (`${r.tipo}:${r.id}`)}
          <span class="inline-flex max-w-full items-center gap-1 rounded-full bg-jade-suave py-0.5 pr-1 pl-2.5 text-xs text-jade">
            <span class="truncate">{tipoTarjeta(r.tipo).nombre}: {r.etiqueta}</span>
            <button type="button" class="grid size-5 place-items-center rounded-full hover:bg-papel" aria-label="Quitar {r.etiqueta}" onclick={() => (elegidos = elegidos.filter((x) => x !== r))}>
              <Icono nombre="close" tam={14} />
            </button>
          </span>
        {/each}
      </div>
    {/if}
  </div>
  {#snippet pie()}
    <span class="mr-auto text-xs text-tinta-3">Hasta {MAX} por mensaje.</span>
    <Boton variante="quieto" onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" onclick={() => onadjuntar(elegidos)}>{elegidos.length ? `Adjuntar ${elegidos.length}` : 'Adjuntar'}</Boton>
  {/snippet}
</Dialogo>
