<script lang="ts">
  /**
   * Los artículos de una encomienda: cada uno es un paquete (por peso, con
   * medidas si se quieren) o un especial del catálogo (precio fijo), con
   * cuántos bultos iguales lleva y qué contiene. Junto a cada uno, el importe
   * que ya cotizó la pantalla. Angosto, cada artículo en dos filas; ancho,
   * en una.
   */
  import { articuloNuevo, bultos } from '#lib/dominio/encomienda/reglas.ts'
  import type { ArticuloPedido, CotizacionEncomienda, EspecialOpcion, TipoArticulo } from '#lib/dominio/encomienda/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  let { articulos = $bindable(), especiales, cotizacion = null, porCobrar = false, intentado = false }: {
    articulos: ArticuloPedido[]
    especiales: EspecialOpcion[]
    cotizacion?: CotizacionEncomienda | null
    /** Por cobrar: solo los especiales que lo admiten. */
    porCobrar?: boolean
    /** Ya se intentó registrar: marca lo que falta. */
    intentado?: boolean
  } = $props()

  const TIPOS: Array<{ id: TipoArticulo; nombre: string }> = [
    { id: 'paquete', nombre: 'Paquete' },
    { id: 'especial', nombre: 'Especial' },
  ]
  const MEDIDAS = [
    { campo: 'alto', etiqueta: 'Alto' },
    { campo: 'ancho', etiqueta: 'Ancho' },
    { campo: 'largo', etiqueta: 'Largo' },
  ] as const

  const visibles = $derived(porCobrar ? especiales.filter((e) => e.permitePorCobrar) : especiales)
  const total = $derived(bultos(articulos))
  /** El importe de cada línea, si la cotización es de estos mismos artículos. */
  const importes = $derived(cotizacion?.articulos.length === articulos.length ? cotizacion.articulos.map((l) => l.importe.texto) : [])

  const numero = (t: string) => (t.trim() === '' ? null : Number(t.replace(',', '.')))
  function tipo(i: number, t: TipoArticulo) {
    const a = articulos[i]!
    if (a.tipo === t) return
    articulos[i] = { ...a, tipo: t, especial: null, peso: null }
  }
  const agregar = (t: TipoArticulo) => (articulos = [...articulos, articuloNuevo(t)])
  const quitar = (i: number) => (articulos = articulos.filter((_, j) => j !== i))
</script>

<div class="@container flex flex-col gap-2">
  {#if articulos.length}
    <ol class="flex flex-col gap-2">
      {#each articulos as a, i (i)}
        {@const n = i + 1}
        <li class="flex flex-col gap-2 rounded-md border border-linea bg-papel p-2.5">
          <div class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 @2xl:grid-cols-[auto_minmax(0,1fr)_7rem_6rem_auto]">
            <Segmentado opciones={TIPOS} valor={a.tipo} etiqueta="Tipo del artículo {n}" onelegir={(t) => tipo(i, t)} />
            <button type="button" class="grid size-9 place-items-center justify-self-end rounded-md text-tinta-2 hover:bg-rojo-suave hover:text-rojo @2xl:order-last" aria-label="Quitar el artículo {n}" title="Quitar" onclick={() => quitar(i)}><Icono nombre="delete-outline" tam={19} /></button>
            {#if a.tipo === 'especial'}
              <select class="{seleccion} col-span-2 @2xl:col-span-1" aria-label="Especial del artículo {n}" aria-invalid={intentado && !a.especial} value={a.especial ?? ''} onchange={(e) => (a.especial = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
                <option value="">Elegir el especial</option>
                {#each visibles as s (s.id)}<option value={s.id}>{s.nombre}, {s.precio.texto}</option>{/each}
              </select>
            {:else}
              <span class="relative col-span-2 @2xl:col-span-1">
                <input class="{control} pr-9 tabular-nums" inputmode="decimal" placeholder="Peso" aria-label="Peso en libras del artículo {n}" aria-invalid={intentado && !(Number(a.peso) > 0)} value={a.peso ?? ''} oninput={(e) => (a.peso = numero(e.currentTarget.value))} />
                <span class="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-tinta-3">lb</span>
              </span>
            {/if}
            <span class="relative">
              <span class="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-tinta-3">×</span>
              <input class="{control} pl-7 tabular-nums" type="number" min="1" max="100" aria-label="Bultos del artículo {n}" value={a.cantidad} oninput={(e) => (a.cantidad = Math.max(1, Math.min(100, Math.trunc(Number(e.currentTarget.value) || 1))))} />
            </span>
            <span class="text-right tabular-nums {importes[i] ? 'font-medium' : 'text-tinta-3'}">{importes[i] ?? '—'}</span>
          </div>
          <div class="flex flex-col gap-2 @2xl:flex-row">
            <input class="{control} flex-1" maxlength="255" placeholder="Qué lleva: contenido, color, marcas" aria-label="Descripción del artículo {n}" value={a.descripcion ?? ''} oninput={(e) => (a.descripcion = e.currentTarget.value || null)} />
            {#if a.tipo === 'paquete'}
              <div class="flex items-center gap-1.5" role="group" aria-label="Medidas del artículo {n} en centímetros, si se quieren">
                {#each MEDIDAS as m (m.campo)}
                  <input class="{control} w-20 tabular-nums" inputmode="numeric" placeholder={m.etiqueta} aria-label={m.etiqueta} value={a[m.campo] ?? ''} oninput={(e) => (a[m.campo] = numero(e.currentTarget.value))} />
                {/each}
                <span class="text-sm text-tinta-3">cm</span>
              </div>
            {/if}
          </div>
        </li>
      {/each}
    </ol>
  {:else}
    <p class="rounded-md border border-dashed border-linea-2 p-4 text-center text-sm text-tinta-2">Agrega un paquete, que se cobra por peso, o un especial, que tiene precio fijo.</p>
  {/if}
  <div class="flex flex-wrap items-center gap-2">
    <Boton tam="sm" icono="add" onclick={() => agregar('paquete')}>Paquete</Boton>
    <Boton tam="sm" icono="add" disabled={!visibles.length} onclick={() => agregar('especial')}>Especial</Boton>
    {#if total}<span class="ml-auto text-sm text-tinta-2">{total} {total === 1 ? 'bulto' : 'bultos'}</span>{/if}
  </div>
</div>
