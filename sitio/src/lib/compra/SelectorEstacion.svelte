<script lang="ts">
  /**
   * Campo de estación: un botón que abre un panel con buscador y la lista
   * agrupada por departamento (hoja desde abajo en el teléfono, panel al
   * centro en pantallas grandes). Se escribe para filtrar (sin tildes ni
   * mayúsculas) y se elige con el dedo, el ratón o las flechas y Enter.
   */
  import { Dialog } from 'bits-ui'
  import { tick } from 'svelte'
  import type { Estacion } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  interface Grupo {
    departamento: string
    estaciones: Estacion[]
  }

  let {
    valor = $bindable(),
    grupos,
    etiqueta,
    marcador,
    vacio,
    cargando = false,
    deshabilitado = false,
    alElegir,
  }: {
    valor: number | null
    grupos: Grupo[]
    /** «Salgo de», «Voy a». */
    etiqueta: string
    marcador: string
    vacio?: string
    cargando?: boolean
    deshabilitado?: boolean
    alElegir?: (id: number) => void
  } = $props()

  const lengua = usarIdioma()
  const id = $props.id()
  let abierto = $state(false)
  let filtro = $state('')
  let activo = $state(0)
  let lista = $state<HTMLElement | null>(null)

  const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
  const nombre = $derived(grupos.flatMap((g) => g.estaciones).find((e) => e.id === valor)?.nombre ?? '')
  const visibles = $derived.by(() => {
    const q = normalizar(filtro.trim())
    if (!q) return grupos
    return grupos
      .map((g) => ({
        ...g,
        estaciones: g.estaciones.filter((e) => normalizar(`${e.nombre} ${g.departamento}`).includes(q)),
      }))
      .filter((g) => g.estaciones.length)
  })
  /** Las estaciones en el orden en que se ven (para las flechas). */
  const planas = $derived(visibles.flatMap((g) => g.estaciones))

  $effect(() => {
    // Al escribir, la primera que coincide queda marcada.
    void filtro
    activo = 0
  })

  async function abrir(v: boolean) {
    abierto = v
    if (!v) return
    filtro = ''
    activo = Math.max(0, planas.findIndex((e) => e.id === valor))
    await tick()
    lista?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'center' })
  }

  function elegir(e: Estacion) {
    valor = e.id
    abierto = false
    alElegir?.(e.id)
  }

  async function teclas(ev: KeyboardEvent) {
    if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') {
      ev.preventDefault()
      const n = planas.length
      if (!n) return
      activo = (activo + (ev.key === 'ArrowDown' ? 1 : n - 1)) % n
      await tick()
      lista?.querySelector(`#${id}-op-${activo}`)?.scrollIntoView({ block: 'nearest' })
    } else if (ev.key === 'Enter') {
      ev.preventDefault()
      const e = planas[activo]
      if (e) elegir(e)
    }
  }

  const indice = (e: Estacion) => planas.indexOf(e)
</script>

<Dialog.Root open={abierto} onOpenChange={abrir}>
  <Dialog.Trigger
    class="campo-estacion group"
    disabled={deshabilitado}
    aria-label="{etiqueta}: {nombre || marcador}"
  >
    <span class="text-xs font-semibold text-grava">{etiqueta}</span>
    <span class="flex min-w-0 items-center gap-2">
      <span class="truncate text-lg font-semibold {nombre ? 'text-tinta' : 'text-grava/80'}">
        {nombre || (cargando ? lengua.t('comun.cargando') : marcador)}
      </span>
      <Icono nombre="abajo" tam={20} class="ml-auto shrink-0 text-grava transition-transform group-data-[state=open]:rotate-180" />
    </span>
  </Dialog.Trigger>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-40 bg-flota/40 backdrop-blur-[2px]" />
    <Dialog.Content
      class="hoja fixed inset-x-0 bottom-0 z-50 flex max-h-[88dvh] flex-col rounded-t-boleto bg-papel shadow-2xl outline-none md:inset-x-auto md:top-[12vh] md:bottom-auto md:left-1/2 md:max-h-[70vh] md:w-[28rem] md:-translate-x-1/2 md:rounded-boleto"
      onOpenAutoFocus={(e) => {
        e.preventDefault()
        document.getElementById(`${id}-filtro`)?.focus()
      }}
    >
      <div class="flex items-center justify-between gap-3 px-5 pt-4">
        <Dialog.Title class="text-lg font-bold text-flota">{etiqueta}</Dialog.Title>
        <Dialog.Close class="btn btn-texto -mr-2" aria-label={lengua.t('nav.cerrar')}><Icono nombre="cerrar" tam={22} /></Dialog.Close>
      </div>
      <div class="relative px-5 pt-3 pb-3">
        <Icono nombre="buscar" tam={18} class="pointer-events-none absolute top-1/2 left-8.5 -translate-y-1/2 text-grava" />
        <input
          id="{id}-filtro"
          type="search"
          class="caja pl-10"
          placeholder={lengua.t('buscador.buscarEstacion')}
          autocomplete="off"
          role="combobox"
          aria-expanded="true"
          aria-controls="{id}-lista"
          aria-activedescendant={planas.length ? `${id}-op-${activo}` : undefined}
          bind:value={filtro}
          onkeydown={teclas}
        />
      </div>
      <div bind:this={lista} id="{id}-lista" role="listbox" aria-label={etiqueta} class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 pb-4">
        {#if !planas.length}
          <p class="px-3 py-6 text-center text-grava">{grupos.length ? lengua.t('buscador.sinResultados') : (vacio ?? lengua.t('buscador.sinResultados'))}</p>
        {/if}
        {#each visibles as g (g.departamento)}
          <div role="group" aria-labelledby="{id}-g-{g.departamento}">
            <div id="{id}-g-{g.departamento}" class="sticky top-0 z-10 bg-papel px-3 pt-3 pb-1 text-sm font-semibold text-grava">{g.departamento}</div>
            {#each g.estaciones as e (e.id)}
              {@const i = indice(e)}
              <div
                id="{id}-op-{i}"
                role="option"
                tabindex="-1"
                aria-selected={e.id === valor}
                class="flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 text-base {i === activo ? 'bg-flota-suave' : ''} {e.id === valor ? 'font-semibold text-flota' : ''}"
                onclick={() => elegir(e)}
                onkeydown={(ev) => ev.key === 'Enter' && elegir(e)}
                onpointermove={() => (activo = i)}
              >
                <span>{e.nombre}</span>
                {#if e.id === valor}<Icono nombre="bien" tam={20} />{/if}
              </div>
            {/each}
          </div>
        {/each}
      </div>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>

<style>
  :global(.campo-estacion) {
    display: flex;
    min-width: 0;
    width: 100%;
    flex-direction: column;
    align-items: stretch;
    gap: 0.125rem;
    border-radius: 0.75rem;
    padding: 0.625rem 0.875rem;
    text-align: left;
    cursor: pointer;
    transition: background-color 0.15s;
  }
  :global(.campo-estacion:hover:not(:disabled)) {
    background: var(--color-cielo);
  }
  :global(.campo-estacion:disabled) {
    cursor: default;
    opacity: 0.55;
  }
</style>
