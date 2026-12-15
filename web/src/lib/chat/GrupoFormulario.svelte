<script lang="ts">
  /**
   * Crear o editar un grupo: nombre, quién escribe (todos o solo algunos) y
   * los miembros. En un grupo dirigido se marca quiénes escriben además del
   * dueño. Los grupos miembros se conservan tal como están.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { coincide } from '#lib/dominio/chat/modelo.ts'
  import type { Canal, ModoGrupo } from '#lib/dominio/chat/tipos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Avatar from './Avatar.svelte'
  import { chat } from './estado.svelte.ts'

  let { canal = null, onlisto, oncerrar }: { canal?: Canal | null; onlisto: (id: number) => void; oncerrar: () => void } = $props()

  const inicial = untrack(() => canal)
  let nombre = $state(inicial?.nombre ?? '')
  let modo = $state<ModoGrupo>(inicial?.modo ?? 'abierto')
  let miembros = $state<number[]>(inicial?.miembros.filter((m) => m.via === null && m.id !== inicial.dueno).map((m) => m.id) ?? [])
  let emisores = $state<number[]>(inicial?.miembros.filter((m) => m.emisor).map((m) => m.id) ?? [])
  let buscar = $state('')
  let guardando = $state(false)
  let error = $state('')
  let intento = $state(false)

  $effect(() => {
    void chat.cargarContactos().catch((e) => (error = textoDeError(e)))
  })

  const personas = $derived((chat.contactosOrdenados ?? []).filter((p) => coincide(`${p.nombre} ${p.lugar ?? ''}`, buscar)))
  const elegidos = $derived((chat.contactos ?? []).filter((p) => miembros.includes(p.id)))
  const errorNombre = $derived(intento && !nombre.trim() ? 'Ponle un nombre al grupo.' : null)
  const errorMiembros = $derived(intento && !miembros.length ? 'Elige al menos a una persona.' : null)

  const alternar = (lista: number[], id: number) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id])

  async function guardar() {
    intento = true
    if (!nombre.trim() || !miembros.length) return
    guardando = true
    error = ''
    try {
      if (inicial) {
        await chat.editarGrupo(inicial.id, {
          nombre: nombre.trim(),
          modo: inicial.esSubgrupo ? 'abierto' : modo,
          miembros,
          emisores: modo === 'dirigido' ? emisores.filter((id) => miembros.includes(id)) : [],
          subgrupos: inicial.subgrupos.map((s) => ({ id: s.id, emisor: modo === 'dirigido' && s.emisor })),
        })
        onlisto(inicial.id)
      } else {
        onlisto(await chat.grupo(nombre.trim(), miembros, modo))
      }
    } catch (e) {
      error = textoDeError(e)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo={inicial ? 'Editar el grupo' : 'Nuevo grupo'} ancho="md" bind:abierto={() => true, (x) => !x && !guardando && oncerrar()}>
  <form id="grupo-form" class="flex flex-col gap-4" onsubmit={(e) => (e.preventDefault(), void guardar())}>
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
    <Campo etiqueta="Nombre" para="grupo-nombre" error={errorNombre}>
      <input id="grupo-nombre" class={control} bind:value={nombre} maxlength="80" aria-invalid={!!errorNombre} placeholder="Taquilla Flores, Pilotos del turno…" />
    </Campo>
    {#if !inicial?.esSubgrupo}
      <div class="flex flex-col gap-1.5">
        <span class="text-sm font-medium text-tinta-2">Quién escribe</span>
        <Segmentado etiqueta="Quién escribe" opciones={[{ id: 'abierto', nombre: 'Todos' }, { id: 'dirigido', nombre: 'Solo algunos' }]} valor={modo} onelegir={(m) => (modo = m as ModoGrupo)} class="self-start" />
        <p class="text-sm text-tinta-3">{modo === 'abierto' ? 'Cualquier miembro puede escribir.' : 'Todos reciben; escriben tú y quienes marques con el lápiz.'}</p>
      </div>
    {/if}

    <div class="flex flex-col gap-1.5">
      <label for="grupo-buscar" class="text-sm font-medium text-tinta-2">Miembros{miembros.length ? ` (${miembros.length})` : ''}</label>
      {#if elegidos.length}
        <div class="flex flex-wrap gap-1.5">
          {#each elegidos as p (p.id)}
            <span class="inline-flex items-center gap-1 rounded-full bg-jade-suave py-0.5 pr-1 pl-2.5 text-xs text-jade">
              {p.nombre}
              <button type="button" class="grid size-5 place-items-center rounded-full hover:bg-papel" aria-label="Quitar a {p.nombre}" onclick={() => (miembros = alternar(miembros, p.id))}><Icono nombre="close" tam={14} /></button>
            </span>
          {/each}
        </div>
      {/if}
      <input id="grupo-buscar" type="search" class={control} placeholder="Busca personas" bind:value={buscar} />
      {#if errorMiembros}<p class="text-sm text-rojo">{errorMiembros}</p>{/if}
      <ul class="-mx-2 flex max-h-64 flex-col overflow-y-auto">
        {#each personas as p (p.id)}
          {@const marcado = miembros.includes(p.id)}
          <li class="flex items-center gap-1">
            <button type="button" class="flex min-w-0 flex-1 items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-realce" aria-pressed={marcado} onclick={() => (miembros = alternar(miembros, p.id))}>
              <Avatar id={p.id} nombre={p.nombre} foto={p.foto} enLinea={chat.estaEnLinea(p.id)} tam="sm" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{p.nombre}</span>
                {#if p.lugar}<span class="block truncate text-xs text-tinta-3">{p.lugar}</span>{/if}
              </span>
              <Icono nombre={marcado ? 'check-circle' : 'radio-button-unchecked'} class={marcado ? 'text-jade' : 'text-linea-2'} />
            </button>
            {#if modo === 'dirigido' && marcado}
              {@const escribe = emisores.includes(p.id)}
              <button type="button" class="grid size-9 flex-none place-items-center rounded-md {escribe ? 'bg-jade-suave text-jade' : 'text-tinta-3 hover:bg-realce'}" aria-pressed={escribe} aria-label="{p.nombre} {escribe ? 'escribe' : 'solo recibe'}" title={escribe ? 'Escribe' : 'Solo recibe'} onclick={() => (emisores = alternar(emisores, p.id))}>
                <Icono nombre={escribe ? 'edit' : 'edit-off-outline'} tam={18} />
              </button>
            {/if}
          </li>
        {:else}
          <li class="px-2 py-3 text-sm text-tinta-3">{chat.contactos ? 'Nadie coincide con la búsqueda.' : 'Cargando…'}</li>
        {/each}
      </ul>
    </div>
  </form>
  {#snippet pie()}
    <Boton variante="quieto" disabled={guardando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" type="submit" form="grupo-form" ocupado={guardando}>{inicial ? 'Guardar el grupo' : 'Crear el grupo'}</Boton>
  {/snippet}
</Dialogo>
