<script lang="ts">
  /** Empezar a hablar con alguien o armar un grupo. */
  import { textoDeError } from '#lib/api/http.ts'
  import { coincide } from '#lib/dominio/chat/modelo.ts'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Avatar from './Avatar.svelte'
  import { chat } from './estado.svelte.ts'

  let { onpersona, ongrupo, oncerrar }: { onpersona: (usuario: number) => void; ongrupo: () => void; oncerrar: () => void } = $props()

  let buscar = $state('')
  let error = $state('')
  $effect(() => {
    void chat.cargarContactos().catch((e) => (error = textoDeError(e)))
  })
  const personas = $derived((chat.contactosOrdenados ?? []).filter((p) => coincide(`${p.nombre} ${p.lugar ?? ''}`, buscar)))
</script>

<Dialogo titulo="Nueva conversación" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-3">
    <button type="button" class="flex items-center gap-3 rounded-md border border-linea px-3 py-2.5 text-left hover:bg-realce" onclick={ongrupo}>
      <span class="grid size-10 place-items-center rounded-full bg-jade-suave text-jade"><Icono nombre="group-add" /></span>
      <span class="min-w-0 flex-1">
        <span class="block font-semibold">Nuevo grupo</span>
        <span class="block text-sm text-tinta-3">Para un equipo, un turno o una ruta</span>
      </span>
      <Icono nombre="chevron-right" class="text-tinta-3" />
    </button>
    <label class="sr-only" for="nueva-buscar">Buscar personas</label>
    <input id="nueva-buscar" type="search" class={control} placeholder="Busca por nombre, estación o agencia" bind:value={buscar} />
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>{/if}
    <ul class="-mx-2 flex max-h-[50dvh] flex-col overflow-y-auto">
      {#each personas as p (p.id)}
        <li>
          <button type="button" class="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-realce" onclick={() => onpersona(p.id)}>
            <Avatar id={p.id} nombre={p.nombre} foto={p.foto} enLinea={chat.estaEnLinea(p.id)} />
            <span class="min-w-0 flex-1">
              <span class="block truncate font-medium">{p.nombre}</span>
              {#if p.lugar}<span class="block truncate text-sm text-tinta-3">{p.lugar}</span>{/if}
            </span>
            {#if chat.fijados.includes(p.id)}<Icono nombre="keep" tam={16} class="text-tinta-3" />{/if}
          </button>
        </li>
      {:else}
        <li class="px-2 py-3 text-sm text-tinta-3">{chat.contactos ? 'Nadie coincide con la búsqueda.' : 'Cargando…'}</li>
      {/each}
    </ul>
  </div>
</Dialogo>
