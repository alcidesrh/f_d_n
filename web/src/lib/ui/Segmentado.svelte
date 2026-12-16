<script lang="ts" generics="T extends string | number">
  /**
   * Opciones excluyentes en una sola fila (periodo, vista). Es un grupo de
   * radios: las flechas mueven la elección y Tab sale del grupo.
   */
  let { opciones, valor, onelegir, etiqueta, class: clase = '' }: { opciones: readonly { id: T; nombre: string }[]; valor: T; onelegir: (id: T) => void; etiqueta: string; class?: string } = $props()
  let botones: HTMLButtonElement[] = $state([])
  const hayElegida = $derived(opciones.some((o) => o.id === valor))

  function tecla(e: KeyboardEvent, i: number) {
    const paso = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    const j = (i + paso + opciones.length) % opciones.length
    onelegir(opciones[j]!.id)
    botones[j]?.focus()
  }
</script>

<div role="radiogroup" aria-label={etiqueta} class="inline-flex rounded-md bg-realce p-0.5 {clase}">
  {#each opciones as o, i (o.id)}
    <button
      bind:this={botones[i]}
      type="button"
      role="radio"
      aria-checked={o.id === valor}
      tabindex={o.id === valor || (!hayElegida && i === 0) ? 0 : -1}
      class="h-8 rounded-[calc(5px*var(--ap-esquinas))] px-3 text-sm whitespace-nowrap transition-colors {o.id === valor ? 'bg-papel font-semibold text-tinta shadow-sm' : 'text-tinta-2 hover:text-tinta'}"
      onclick={() => onelegir(o.id)}
      onkeydown={(e) => tecla(e, i)}>{o.nombre}</button
    >
  {/each}
</div>
