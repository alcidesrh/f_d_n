<script lang="ts">
  /**
   * Destinatarios como fichas: se escribe un nombre o una dirección y se elige
   * de la lista (cuentas de la casa y direcciones de fuera ya usadas) o se
   * confirma con Enter, coma o al salir del campo. Retroceso en el campo vacío
   * quita la última. Pegar una lista también vale.
   */
  import type { Snippet } from 'svelte'
  import Avatar from '#lib/chat/Avatar.svelte'
  import { etiqueta, leerDirecciones, numeroDe } from '#lib/dominio/correo/modelo.ts'
  import type { Contacto, Direccion } from '#lib/dominio/correo/tipos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { fetchContactos } from './api.ts'

  let {
    valor,
    etiqueta: nombreCampo,
    dominio,
    oncambio,
    children,
  }: { valor: Direccion[]; etiqueta: string; dominio: string; oncambio: (v: Direccion[]) => void; children?: Snippet } = $props()

  const id = $props.id()
  let entrada = $state<HTMLInputElement | null>(null)
  let texto = $state('')
  let foco = $state(false)
  let sugerencias = $state.raw<Contacto[]>([])
  let elegida = $state(0)

  const deLaCasa = (direccion: string) => direccion.endsWith(`@${dominio}`)

  let pedido = 0
  $effect(() => {
    const t = texto.trim()
    if (!t) {
      sugerencias = []
      return
    }
    const espera = setTimeout(async () => {
      const n = ++pedido
      const r = await fetchContactos(t).catch(() => [])
      if (n !== pedido) return
      const ya = new Set(valor.map((d) => d.direccion))
      sugerencias = r.filter((c) => !ya.has(c.direccion)).slice(0, 8)
      elegida = 0
    }, 200)
    return () => clearTimeout(espera)
  })

  function agregar(...nuevas: Direccion[]) {
    const ya = new Set(valor.map((d) => d.direccion))
    const sumar = nuevas.filter((d) => !ya.has(d.direccion)).map((d) => ({ direccion: d.direccion, nombre: d.nombre }))
    if (sumar.length) oncambio([...valor, ...sumar])
    texto = ''
    sugerencias = []
  }

  const quitar = (direccion: string) => oncambio(valor.filter((d) => d.direccion !== direccion))

  export function enfocar() {
    entrada?.focus()
  }

  /** Confirma lo escrito si es una dirección; lo que no lo es se queda en el campo. */
  export function confirmar(): boolean {
    if (!texto.trim()) return false
    const { direcciones, resto } = leerDirecciones(texto)
    if (direcciones.length) agregar(...direcciones)
    texto = resto
    return direcciones.length > 0
  }

  function alTeclear(e: KeyboardEvent) {
    const n = sugerencias.length
    if (e.key === 'ArrowDown' && n) {
      e.preventDefault()
      elegida = (elegida + 1) % n
    } else if (e.key === 'ArrowUp' && n) {
      e.preventDefault()
      elegida = (elegida - 1 + n) % n
    } else if (e.key === 'Enter' || e.key === 'Tab' || e.key === ',' || e.key === ';') {
      const s = sugerencias[elegida]
      if (s && e.key !== ',') {
        e.preventDefault()
        agregar(s)
      } else if (texto.trim()) {
        if (confirmar() || e.key !== 'Tab') e.preventDefault()
      }
    } else if (e.key === 'Backspace' && !texto && valor.length) {
      quitar(valor.at(-1)!.direccion)
    } else if (e.key === 'Escape' && n) {
      e.stopPropagation()
      sugerencias = []
    }
  }

  function alPegar(e: ClipboardEvent) {
    const pegado = e.clipboardData?.getData('text') ?? ''
    if (!/[,;\n]/.test(pegado) && !/@/.test(pegado)) return
    e.preventDefault()
    texto = `${texto}${pegado}`
    confirmar()
  }
</script>

<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
<div class="relative flex min-h-11 items-start gap-2 border-b border-linea py-1.5 {foco ? 'border-jade' : ''}" onclick={() => entrada?.focus()}>
  <label for={id} class="w-10 flex-none pt-1.5 text-sm text-tinta-3">{nombreCampo}</label>
  <span class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
    {#each valor as d (d.direccion)}
      <span class="inline-flex h-7 max-w-full items-center gap-1 rounded-full border pr-1 pl-2.5 text-sm {deLaCasa(d.direccion) ? 'border-linea bg-realce' : 'border-ambar/40 bg-ambar-suave'}" title={d.direccion}>
        <span class="truncate">{etiqueta(d)}</span>
        <button type="button" class="grid size-5 place-items-center rounded-full text-tinta-3 hover:bg-linea hover:text-tinta" aria-label="Quitar {d.direccion}" onclick={(e) => (e.stopPropagation(), quitar(d.direccion))}><Icono nombre="close" tam={14} /></button>
      </span>
    {/each}
    <input
      bind:this={entrada}
      bind:value={texto}
      {id}
      type="text"
      class="h-7 min-w-32 flex-1 bg-transparent text-sm outline-none"
      autocomplete="off"
      spellcheck="false"
      role="combobox"
      aria-expanded={foco && sugerencias.length > 0}
      aria-controls="{id}-lista"
      onfocus={() => (foco = true)}
      onblur={() => ((foco = false), confirmar())}
      onkeydown={alTeclear}
      onpaste={alPegar} />
  </span>
  {@render children?.()}
  {#if foco && sugerencias.length}
    <ul id="{id}-lista" role="listbox" class="absolute top-full right-0 left-10 z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-linea bg-papel p-1 shadow-xl">
      {#each sugerencias as s, i (s.direccion)}
        <!-- svelte-ignore a11y_click_events_have_key_events -->
        <li role="option" aria-selected={i === elegida} class="flex cursor-default items-center gap-3 rounded-md px-2 py-1.5 {i === elegida ? 'bg-realce' : ''}"
          onmousedown={(e) => (e.preventDefault(), agregar(s))} onmouseenter={() => (elegida = i)}>
          <Avatar id={numeroDe(s.direccion)} nombre={etiqueta(s)} tam="sm" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm font-medium">{etiqueta(s)}</span>
            <span class="block truncate text-xs text-tinta-3">{s.direccion}</span>
          </span>
          {#if !s.interno}<span class="rounded bg-ambar-suave px-1.5 py-0.5 text-xs text-ambar">De fuera</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</div>
