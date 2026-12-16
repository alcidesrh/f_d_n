<script lang="ts">
  /**
   * Elegir a quién va algo (reenviar un mensaje, compartir un registro):
   * conversaciones de la bandeja y personas, con una búsqueda que sirve para
   * las dos. Con `conNota`, una nota opcional acompaña lo que se envía.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { coincide } from '#lib/dominio/chat/modelo.ts'
  import type { Destinos } from '#lib/dominio/chat/tipos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Avatar from './Avatar.svelte'
  import { chat } from './estado.svelte.ts'

  let {
    titulo,
    descripcion,
    accion,
    vista,
    conNota = false,
    onenviar,
    oncerrar,
  }: {
    titulo: string
    descripcion?: string
    /** El botón: «Reenviar», «Compartir». */
    accion: string
    /** Lo que se va a enviar, en pocas palabras. */
    vista?: string
    /** Ofrecer una nota que va con lo enviado. */
    conNota?: boolean
    onenviar: (d: Destinos, nota: string) => Promise<void>
    oncerrar: () => void
  } = $props()

  let buscar = $state('')
  let usuarios = $state<number[]>([])
  let canales = $state<number[]>([])
  let nota = $state('')
  let enviando = $state(false)
  let error = $state('')

  $effect(() => {
    void chat.cargarContactos().catch((e) => (error = textoDeError(e)))
  })

  // Un directo ya existente cuenta como la persona: se elige una vez.
  const grupos = $derived(chat.bandeja.filter((c) => c.tipo === 'grupo' && c.puedeEscribir && coincide(c.nombre, buscar)))
  const personas = $derived((chat.contactosOrdenados ?? []).filter((p) => coincide(`${p.nombre} ${p.lugar ?? ''}`, buscar)))
  const total = $derived(usuarios.length + canales.length)

  const alternar = (lista: number[], id: number) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id])

  async function enviar() {
    if (!total) return
    enviando = true
    error = ''
    try {
      await onenviar({ usuarios, canales }, nota.trim())
    } catch (e) {
      error = textoDeError(e)
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo {titulo} {descripcion} bind:abierto={() => true, (x) => !x && !enviando && oncerrar()}>
  <div class="flex flex-col gap-3">
    {#if vista}<p class="truncate rounded-md border-l-[3px] border-linea-2 bg-anden px-3 py-2 text-sm text-tinta-2">{vista}</p>{/if}
    <label class="sr-only" for="destinos-buscar">Buscar personas o grupos</label>
    <input id="destinos-buscar" type="search" class={control} placeholder="Busca personas o grupos" bind:value={buscar} />
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}

    <div class="-mx-2 flex max-h-[45dvh] flex-col overflow-y-auto">
      {#if grupos.length}
        <p class="px-2 pt-1 pb-1 text-xs font-medium text-tinta-3">Grupos</p>
        {#each grupos as g (g.id)}
          {@const marcado = canales.includes(g.id)}
          <button type="button" class="flex items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-realce" aria-pressed={marcado} onclick={() => (canales = alternar(canales, g.id))}>
            <Avatar id={g.id} nombre={g.nombre} grupo foto={g.foto} tam="sm" />
            <span class="min-w-0 flex-1 truncate text-sm font-medium">{g.nombre}</span>
            <Icono nombre={marcado ? 'check-circle' : 'radio-button-unchecked'} class={marcado ? 'text-jade' : 'text-linea-2'} />
          </button>
        {/each}
      {/if}
      <p class="px-2 pt-3 pb-1 text-xs font-medium text-tinta-3">Personas</p>
      {#each personas as p (p.id)}
        {@const marcado = usuarios.includes(p.id)}
        <button type="button" class="flex items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-realce" aria-pressed={marcado} onclick={() => (usuarios = alternar(usuarios, p.id))}>
          <Avatar id={p.id} nombre={p.nombre} foto={p.foto} enLinea={chat.estaEnLinea(p.id)} tam="sm" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium">{p.nombre}</span>
            {#if p.lugar}<span class="block truncate text-xs text-tinta-3">{p.lugar}</span>{/if}
          </span>
          <Icono nombre={marcado ? 'check-circle' : 'radio-button-unchecked'} class={marcado ? 'text-jade' : 'text-linea-2'} />
        </button>
      {:else}
        <p class="px-2 py-3 text-sm text-tinta-3">{chat.contactos ? 'Nadie coincide con la búsqueda.' : 'Cargando…'}</p>
      {/each}
    </div>
    {#if conNota}
      <label class="sr-only" for="destinos-nota">Nota</label>
      <textarea id="destinos-nota" class="{control} min-h-16 resize-y py-2" rows="2" maxlength="4000" placeholder="Nota (opcional)" bind:value={nota}></textarea>
    {/if}
  </div>
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Volver</Boton>
    <Boton variante="principal" disabled={!total} ocupado={enviando} onclick={enviar}>{total > 1 ? `${accion} a ${total}` : accion}</Boton>
  {/snippet}
</Dialogo>
