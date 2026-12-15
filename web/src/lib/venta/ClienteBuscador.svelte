<script lang="ts">
  /**
   * Buscar un cliente por NIT, documento, teléfono o nombre (desde 3 letras,
   * al dejar de escribir). Si salen pocos, también los de nombre parecido
   * (ADR-068). «+» lo registra; con uno elegido, el lápiz lo edita. En
   * taquilla, «CF» elige al consumidor final.
   */
  import { Combobox } from 'bits-ui'
  import type { Cliente } from '#lib/dominio/venta/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { buscarClientes, clienteComodin } from './api.ts'
  import ClienteDialogo from './ClienteDialogo.svelte'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { textoDeError } from '#lib/api/http.ts'

  let {
    cliente,
    onelegir,
    placeholder = 'NIT, documento, teléfono o nombre',
    id,
    compacto = false,
    conComodin = false,
  }: {
    cliente: Cliente | null
    onelegir: (c: Cliente | null) => void
    placeholder?: string
    id?: string
    /** Sin botón de editar (filas de pasajeros). */
    compacto?: boolean
    conComodin?: boolean
  } = $props()

  let abierto = $state(false)
  let sugerencias = $state.raw<Cliente[]>([])
  let buscando = $state(false)
  let escrito = $state('')
  let dialogo = $state(false)
  let editando = $state.raw<Cliente | null>(null)
  let eligiendoComodin = $state(false)
  let consulta = 0
  let espera: ReturnType<typeof setTimeout> | undefined

  function alEscribir(texto: string) {
    escrito = texto
    clearTimeout(espera)
    if (texto.trim().length < 3) {
      sugerencias = []
      buscando = false
      return
    }
    buscando = true
    abierto = true
    espera = setTimeout(async () => {
      const n = ++consulta
      try {
        const r = await buscarClientes(texto.trim())
        if (n === consulta) sugerencias = r
      } catch {
        if (n === consulta) sugerencias = []
      } finally {
        if (n === consulta) buscando = false
      }
    }, 350)
  }

  function elegirPorId(v: string) {
    const c = sugerencias.find((s) => String(s.id) === v) ?? null
    if (c) onelegir(c)
  }

  async function elegirComodin() {
    eligiendoComodin = true
    try {
      onelegir(await clienteComodin())
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      eligiendoComodin = false
    }
  }

  function abrirDialogo(c: Cliente | null) {
    editando = c
    dialogo = true
  }

  const boton = 'grid size-10 shrink-0 place-items-center rounded-md border border-linea-2 bg-papel text-tinta-2 hover:bg-realce hover:text-tinta disabled:opacity-40'
</script>

<div class="flex items-stretch gap-1.5">
  <Combobox.Root
    type="single"
    value={cliente ? String(cliente.id) : ''}
    onValueChange={elegirPorId}
    bind:open={abierto}
    inputValue={cliente?.label ?? ''}
    items={sugerencias.map((s) => ({ value: String(s.id), label: s.label }))}>
    <div class="relative min-w-0 flex-1">
      <Icono nombre="search" tam={18} class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3" />
      <Combobox.Input
        {id}
        class="{control} pl-9 {cliente ? 'font-medium' : ''}"
        {placeholder}
        autocomplete="off"
        oninput={(e) => alEscribir(e.currentTarget.value)}
        onfocus={(e) => e.currentTarget.select()} />
      {#if buscando}
        <span class="absolute top-1/2 right-3 size-4 -translate-y-1/2 animate-spin rounded-full border-2 border-tinta-3 border-r-transparent"></span>
      {/if}
    </div>
    <Combobox.Portal>
      <Combobox.Content
        sideOffset={4}
        class="z-50 max-h-80 w-[var(--bits-combobox-anchor-width)] min-w-72 overflow-y-auto rounded-md border border-linea bg-papel p-1 shadow-xl">
        {#each sugerencias as s (s.id)}
          <Combobox.Item value={String(s.id)} label={s.label} class="flex cursor-pointer flex-col rounded px-3 py-2 data-highlighted:bg-realce">
            <span class="font-medium">{s.nombreCompleto}{#if s.parecido}<span class="ml-1 text-xs font-normal text-tinta-3">(nombre parecido)</span>{/if}</span>
            <span class="text-xs text-tinta-2">
              NIT {s.nit}{#if s.numeroDocumento}, documento {s.numeroDocumento}{/if}{#if s.telefono}, tel. {s.telefono}{/if}
            </span>
          </Combobox.Item>
        {:else}
          <div class="px-3 py-2 text-sm text-tinta-2">
            {#if buscando}Buscando…{:else if escrito.trim().length < 3}Escribe al menos 3 letras o números.{:else}
              Nadie coincide. <button type="button" class="font-medium text-jade underline" onclick={() => abrirDialogo(null)}>Registrar cliente</button>
            {/if}
          </div>
        {/each}
      </Combobox.Content>
    </Combobox.Portal>
  </Combobox.Root>
  {#if conComodin}
    <button type="button" class="{boton} w-auto px-2.5 text-sm font-semibold" title="Consumidor final: el cliente no da sus datos" aria-label="Consumidor final" disabled={eligiendoComodin} onclick={elegirComodin}>CF</button>
  {/if}
  <button type="button" class={boton} title="Registrar cliente" aria-label="Registrar cliente" onclick={() => abrirDialogo(null)}>
    <Icono nombre="person-add-outline" tam={20} />
  </button>
  {#if !compacto}
    <button type="button" class={boton} title="Editar cliente" aria-label="Editar cliente" disabled={!cliente || cliente.comodin} onclick={() => abrirDialogo(cliente)}>
      <Icono nombre="edit-outline" tam={20} />
    </button>
  {/if}
</div>

<ClienteDialogo bind:abierto={dialogo} cliente={editando} sugerido={escrito} onguardado={onelegir} />
