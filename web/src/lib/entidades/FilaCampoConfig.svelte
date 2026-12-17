<script lang="ts">
  /**
   * Una columna del listado o un campo del formulario en el editor de
   * configuración: título, visible y, en el listado, ordenar, filtrar,
   * autocompletar y editar en línea; lo demás (tipo, grupo o ancho y `attrs`)
   * se abre con «Más». `field` es la propiedad de la entidad y solo se muestra.
   * La posición es el lugar en la lista: se cambia arrastrando o con las
   * flechas.
   */
  import { untrack } from 'svelte'
  import { anchoValido, leerAtributos, type CampoFormularioDto, type ColumnaDto } from '#lib/dominio/entidades/editorConfiguracion.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let {
    fila = $bindable(),
    indice,
    total,
    variante,
    arrastrando = false,
    destino = false,
    onvisible,
    onmover,
    onerror,
    onarrastre,
  }: {
    fila: ColumnaDto | CampoFormularioDto
    indice: number
    total: number
    variante: 'listado' | 'formulario'
    arrastrando?: boolean
    destino?: boolean
    onvisible: (visible: boolean) => void
    onmover: (hasta: number) => void
    onerror: (clave: string, mal: boolean) => void
    onarrastre: (fase: 'inicio' | 'fin') => void
  } = $props()

  const id = $derived(`campo-${variante}-${String(fila.id).replace(/\W/g, '-')}`)
  const col = $derived(variante === 'listado' ? (fila as ColumnaDto) : null)
  const campo = $derived(variante === 'formulario' ? (fila as CampoFormularioDto) : null)
  let abierto = $state(false)
  let textoAttrs = $state(untrack(() => (fila.attrs ? JSON.stringify(fila.attrs) : '')))
  const attrsMal = $derived(leerAtributos(textoAttrs) === undefined)
  const anchoMal = $derived(col ? !anchoValido(col.width) : false)

  $effect(() => onerror(`${fila.id}#attrs`, attrsMal))
  $effect(() => onerror(`${fila.id}#width`, anchoMal))
  $effect(() => () => (onerror(`${untrack(() => fila.id)}#attrs`, false), onerror(`${untrack(() => fila.id)}#width`, false)))
  $effect(() => {
    if (attrsMal || anchoMal) abierto = true
  })

  function attrs(texto: string) {
    textoAttrs = texto
    const v = leerAtributos(texto)
    if (v !== undefined) fila.attrs = v
  }

  function teclas(e: KeyboardEvent) {
    if (e.key === 'ArrowUp' && indice > 0) (e.preventDefault(), onmover(indice - 1))
    else if (e.key === 'ArrowDown' && indice < total - 1) (e.preventDefault(), onmover(indice + 1))
  }

  const casilla = 'flex items-center gap-1.5 text-sm text-tinta-2 select-none'
  const flecha = 'grid size-7 place-items-center rounded text-tinta-3 hover:bg-realce hover:text-tinta disabled:opacity-30 disabled:hover:bg-transparent'
</script>

<div class="relative rounded-lg border transition-colors {destino ? 'border-jade' : 'border-linea'} {arrastrando ? 'opacity-40' : ''} {fila.visible ? 'bg-papel' : 'bg-anden'}">
  <div class="flex flex-wrap items-center gap-x-3 gap-y-2 py-2 pr-3 pl-1">
    <div class="flex items-center">
      <button
        type="button"
        draggable="true"
        class="grid h-9 w-6 cursor-grab place-items-center text-tinta-3 hover:text-tinta active:cursor-grabbing"
        aria-label="Mover {fila.label || fila.field}: usa las flechas arriba y abajo"
        title="Arrastra para cambiar la posición"
        onkeydown={teclas}
        ondragstart={(e) => {
          e.dataTransfer?.setData('text/plain', String(indice))
          if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move'
          onarrastre('inicio')
        }}
        ondragend={() => onarrastre('fin')}><Icono nombre="drag-indicator" tam={20} /></button>
      <span class="w-7 text-center text-xs font-semibold text-tinta-3 tabular-nums" title="Posición">{indice + 1}</span>
    </div>
    <div class="flex min-w-48 flex-1 items-center gap-2">
      <input id="{id}-titulo" class="{control} h-9 min-w-0 flex-1 {fila.visible ? '' : 'text-tinta-2'}" aria-label="Título de {fila.field}" placeholder={fila.field} bind:value={() => fila.label ?? '', (v) => (fila.label = v || null)} />
      <code class="hidden w-36 truncate text-xs text-tinta-3 @2xl:block" title="Propiedad de la entidad: no se cambia">{fila.field}</code>
    </div>
    <div class="flex flex-wrap items-center gap-x-4 gap-y-1">
      <label class={casilla}><input type="checkbox" class="size-4 accent-jade" checked={fila.visible} onchange={(e) => onvisible(e.currentTarget.checked)} />Visible</label>
      {#if col}
        <label class={casilla}><input type="checkbox" class="size-4 accent-jade" bind:checked={() => !!col.sortable, (v) => (col.sortable = v)} />Ordenar</label>
        <label class={casilla}><input type="checkbox" class="size-4 accent-jade" bind:checked={() => !!col.filterable, (v) => (col.filterable = v)} />Filtrar</label>
        <label class={casilla} title="Relación con muchos registros: el filtro busca en el servidor al teclear en lugar de cargarlos todos"><input type="checkbox" class="size-4 accent-jade" bind:checked={() => !!col.autocomplete, (v) => (col.autocomplete = v)} />Autocompletar</label>
        <label class={casilla} title="Se edita en línea en el listado"><input type="checkbox" class="size-4 accent-jade" bind:checked={() => !!col.editable, (v) => (col.editable = v)} />En línea</label>
      {/if}
    </div>
    <div class="ml-auto flex items-center">
      <button type="button" class={flecha} aria-label="Subir {fila.label || fila.field}" disabled={indice === 0} onclick={() => onmover(indice - 1)}><Icono nombre="arrow-upward" tam={18} /></button>
      <button type="button" class={flecha} aria-label="Bajar {fila.label || fila.field}" disabled={indice === total - 1} onclick={() => onmover(indice + 1)}><Icono nombre="arrow-downward" tam={18} /></button>
      <button type="button" class="{flecha} w-auto px-2 text-xs {attrsMal || anchoMal ? 'text-rojo' : ''}" aria-expanded={abierto} aria-controls="{id}-mas" onclick={() => (abierto = !abierto)}>
        Más<Icono nombre={abierto ? 'expand-less' : 'expand-more'} tam={18} />
      </button>
    </div>
  </div>
  {#if abierto}
    <div id="{id}-mas" class="grid gap-3 border-t border-linea px-4 py-3 @2xl:grid-cols-[10rem_10rem_minmax(0,1fr)]">
      <label class="flex flex-col gap-1 text-xs text-tinta-3">
        Tipo
        <input class="{control} h-9 font-mono text-sm" list="tipos-campo" placeholder="automático" bind:value={() => fila.kind ?? '', (v) => (fila.kind = v.trim() || null)} />
      </label>
      {#if col}
        <label class="flex flex-col gap-1 text-xs {anchoMal ? 'text-rojo' : 'text-tinta-3'}">
          Ancho{anchoMal ? ': no es válido' : ''}
          <input class="{control} h-9 font-mono text-sm" placeholder="automático" aria-invalid={anchoMal} title="xs, sm, md, lg o xl; 12rem o 160px; 2fr. Vacío: flexible." bind:value={() => col.width ?? '', (v) => (col.width = v || null)} />
        </label>
      {:else if campo}
        <label class="flex flex-col gap-1 text-xs text-tinta-3">
          Grupo
          <input class="{control} h-9 text-sm" placeholder="Sin grupo" bind:value={() => campo.groupName ?? '', (v) => (campo.groupName = v || null)} />
        </label>
      {/if}
      <label class="flex min-w-0 flex-col gap-1 text-xs {attrsMal ? 'text-rojo' : 'text-tinta-3'} {campo ? '@2xl:col-span-2' : ''}">
        Atributos en JSON{attrsMal ? ': no es un objeto JSON válido' : ''}
        <input class="{control} h-9 font-mono text-sm" placeholder={'{ "class": "text-right" }'} aria-invalid={attrsMal} value={textoAttrs} oninput={(e) => attrs(e.currentTarget.value)} />
      </label>
      <p class="text-xs text-tinta-3 @2xl:col-span-3">Propiedad: <code>{fila.field}</code></p>
    </div>
  {/if}
</div>
