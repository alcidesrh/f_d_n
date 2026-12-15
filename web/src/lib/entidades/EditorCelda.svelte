<script lang="ts">
  /**
   * Editar una celda del listado sin abrir el formulario. Enter o salir del
   * campo guarda; Escape deja el valor como estaba. Elegir en una lista
   * (relación, sí o no) guarda al momento.
   */
  import { onMount } from 'svelte'
  import type { Columna } from '#lib/dominio/entidades/listado.ts'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import SelectorRelacion from './SelectorRelacion.svelte'

  let { columna, valor, onguardar, oncancelar }: { columna: Columna; valor: unknown; onguardar: (v: unknown) => void; oncancelar: () => void } = $props()

  let campo = $state<HTMLInputElement | HTMLSelectElement | null>(null)
  let listo = false

  const relacion = (v: unknown) => (v && typeof v === 'object' ? String((v as { id?: unknown }).id ?? '') || null : typeof v === 'string' ? v : null)
  const inicial = (v: unknown): string => {
    if (v === null || v === undefined) return ''
    if (columna.tipo === 'fecha' && typeof v === 'string') return v.slice(0, 10)
    if (columna.tipo === 'hora' && typeof v === 'string') return (v.match(/\d{2}:\d{2}/) ?? [''])[0]
    return String(v)
  }

  function guardar(v: unknown) {
    if (listo) return
    listo = true
    onguardar(v)
  }
  function cancelar() {
    if (listo) return
    listo = true
    oncancelar()
  }
  function teclas(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      cancelar()
    } else if (e.key === 'Enter' && campo instanceof HTMLInputElement) {
      e.preventDefault()
      guardar(campo.value)
    }
  }

  onMount(() => {
    campo?.focus()
    if (campo instanceof HTMLInputElement && columna.tipo !== 'fecha' && columna.tipo !== 'hora') campo.select()
  })
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="-mx-1.5 -my-1 min-w-36" onkeydown={teclas}>
  {#if columna.tipo === 'relacion'}
    <SelectorRelacion destino={columna.destino} valor={relacion(valor)} placeholder="Sin valor" onelegir={(v) => guardar(v)} />
  {:else if columna.tipo === 'booleano'}
    <select bind:this={campo} class="{seleccion} h-9" aria-label={columna.titulo} value={valor === true ? 'true' : valor === false ? 'false' : ''} onchange={(e) => guardar(e.currentTarget.value === '' ? null : e.currentTarget.value === 'true')} onblur={cancelar}>
      <option value="">Sin valor</option><option value="true">Sí</option><option value="false">No</option>
    </select>
  {:else}
    <input
      bind:this={campo}
      class="{control} h-9"
      aria-label={columna.titulo}
      type={columna.tipo === 'fecha' ? 'date' : columna.tipo === 'hora' ? 'time' : 'text'}
      inputmode={columna.tipo === 'numero' ? 'decimal' : undefined}
      value={inicial(valor)}
      onblur={(e) => guardar(e.currentTarget.value)} />
  {/if}
  {#if columna.tipo === 'relacion'}
    <button type="button" class="mt-1 text-xs text-tinta-2 hover:text-tinta" onclick={cancelar}>Dejar como estaba</button>
  {:else}
    <p class="mt-1 text-xs text-tinta-3">Enter guarda, Esc lo deja como estaba</p>
  {/if}
</div>
