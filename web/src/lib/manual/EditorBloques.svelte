<script lang="ts">
  /**
   * El contenido de un tutorial en edición: los bloques en orden, cada uno
   * con sus campos, para subir, bajar o quitar; abajo, agregar uno de cada
   * tipo. Los de archivo se eligen (o suben) en la biblioteca; `recursos`
   * guarda los elegidos para la vista previa.
   */
  import { tamano } from '#lib/dominio/correo/modelo.ts'
  import { bloqueNuevo, moverBloque, TIPOS_BLOQUE } from '#lib/dominio/manual/reglas.ts'
  import type { Bloque, BloqueArchivo, Recurso, TipoBloque, TipoRecurso, TonoAviso } from '#lib/dominio/manual/tipos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { urlRecurso } from './api.ts'
  import Biblioteca from './Biblioteca.svelte'

  let { bloques, recursos, oncambio }: {
    bloques: Bloque[]
    recursos: Record<string, Recurso>
    oncambio: (bloques: Bloque[], recursos: Record<string, Recurso>) => void
  } = $props()

  const TONOS: { id: TonoAviso; nombre: string }[] = [
    { id: 'consejo', nombre: 'Consejo' },
    { id: 'info', nombre: 'Para saber' },
    { id: 'advertencia', nombre: 'Atención' },
  ]
  const tipoDe = (b: Bloque) => TIPOS_BLOQUE.find((t) => t.tipo === b.tipo)!
  const archivo = (b: BloqueArchivo) => (b.recurso === null ? null : (recursos[String(b.recurso)] ?? null))
  const area = `${control} h-auto min-h-20 py-2 leading-relaxed [field-sizing:content]`

  /** Clave estable de cada bloque para el `each` (los bloques se reemplazan en cada cambio). */
  let siguiente = 0
  // svelte-ignore state_referenced_locally
  let claves = $state<number[]>(bloques.map(() => siguiente++))
  $effect.pre(() => {
    if (bloques.length !== claves.length) claves = bloques.map(() => siguiente++)
  })

  const cambiar = (i: number, cambio: Record<string, unknown>) => oncambio(bloques.map((b, j) => (j === i ? ({ ...b, ...cambio } as Bloque) : b)), recursos)

  function mover(i: number, delta: number) {
    claves = moverBloque(claves, i, delta)
    oncambio(moverBloque(bloques, i, delta), recursos)
  }

  function quitar(i: number) {
    claves = claves.filter((_, j) => j !== i)
    oncambio(bloques.filter((_, j) => j !== i), recursos)
  }

  /** El bloque para el que se elige archivo en la biblioteca, con su tipo. */
  let eligiendo = $state<{ indice: number; tipo: TipoRecurso } | null>(null)

  function agregar(tipo: TipoBloque) {
    const nuevos = [...bloques, bloqueNuevo(tipo)]
    claves = [...claves, siguiente++]
    oncambio(nuevos, recursos)
    // Un bloque de archivo nace pidiendo el archivo.
    if (tipo === 'imagen' || tipo === 'video' || tipo === 'documento') eligiendo = { indice: nuevos.length - 1, tipo }
  }

  function alElegir(r: Recurso) {
    const e = eligiendo
    if (!e) return
    eligiendo = null
    oncambio(bloques.map((b, j) => (j === e.indice ? ({ ...b, recurso: r.id } as Bloque) : b)), { ...recursos, [String(r.id)]: r })
  }

  const boton = 'grid size-8 place-items-center rounded text-tinta-3 hover:bg-realce hover:text-tinta disabled:pointer-events-none disabled:opacity-30'
</script>

<div class="flex flex-col gap-3">
  {#if !bloques.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-6 text-center text-sm text-tinta-2">Todavía no tiene contenido. Agregue bloques con los botones de abajo: texto, subtítulos, avisos, imágenes, videos y documentos.</p>
  {/if}

  {#each bloques as b, i (claves[i])}
    {@const t = tipoDe(b)}
    <section class="flex flex-col gap-2.5 rounded-lg border border-linea bg-papel p-3" aria-label="Bloque {i + 1}: {t.etiqueta}">
      <header class="flex items-center gap-1">
        <Icono nombre={t.icono} tam={18} class="text-tinta-2" />
        <span class="flex-1 pl-1 text-sm font-medium">{t.etiqueta}</span>
        <button type="button" class={boton} disabled={i === 0} title="Subir" aria-label="Subir el bloque {i + 1}" onclick={() => mover(i, -1)}><Icono nombre="arrow-upward" tam={18} /></button>
        <button type="button" class={boton} disabled={i === bloques.length - 1} title="Bajar" aria-label="Bajar el bloque {i + 1}" onclick={() => mover(i, 1)}><Icono nombre="arrow-downward" tam={18} /></button>
        <button type="button" class="{boton} hover:bg-rojo-suave hover:text-rojo" title="Quitar" aria-label="Quitar el bloque {i + 1}" onclick={() => quitar(i)}><Icono nombre="delete-outline" tam={18} /></button>
      </header>

      {#if b.tipo === 'titulo'}
        <input class="{control} font-semibold" value={b.texto} maxlength={160} placeholder="Subtítulo" aria-label="Subtítulo" oninput={(e) => cambiar(i, { texto: e.currentTarget.value })} />
      {:else if b.tipo === 'texto'}
        <textarea class={area} rows={4} value={b.texto} placeholder="Escriba aquí. Una línea en blanco separa párrafos." aria-label="Texto" oninput={(e) => cambiar(i, { texto: e.currentTarget.value })}></textarea>
      {:else if b.tipo === 'aviso'}
        <Segmentado opciones={TONOS} valor={b.tono} onelegir={(v) => cambiar(i, { tono: v })} etiqueta="Tipo de aviso" class="self-start" />
        <textarea class={area} rows={2} value={b.texto} placeholder="Lo que conviene saber o tener en cuenta." aria-label="Texto del aviso" oninput={(e) => cambiar(i, { texto: e.currentTarget.value })}></textarea>
      {:else}
        {@const r = archivo(b)}
        <div class="flex items-center gap-3 rounded-md bg-realce p-2">
          {#if r}
            {#if b.tipo === 'imagen'}
              <img src={urlRecurso(r)} alt="" class="size-14 shrink-0 rounded object-cover" />
            {:else}
              <span class="grid size-14 shrink-0 place-items-center rounded bg-papel text-tinta-2"><Icono nombre={b.tipo === 'video' ? 'smart-display-outline' : 'description-outline'} tam={28} /></span>
            {/if}
            <span class="min-w-0 flex-1">
              <span class="block truncate text-sm font-medium">{r.nombre}</span>
              <span class="block text-xs text-tinta-2">{tamano(r.tamano)}</span>
            </span>
          {:else}
            <span class="flex-1 px-1 text-sm text-tinta-2">{b.recurso === null ? 'Sin archivo.' : 'El archivo ya no está en la biblioteca.'}</span>
          {/if}
          <Boton tam="sm" variante={b.recurso === null ? 'principal' : 'normal'} onclick={() => (eligiendo = { indice: i, tipo: b.tipo })}>
            {b.recurso === null ? `Elegir ${t.etiqueta.toLowerCase()}` : 'Cambiar'}
          </Boton>
        </div>
        <input class={control} value={b.pie ?? ''} maxlength={300} placeholder={b.tipo === 'documento' ? 'Título del documento (si no, su nombre)' : 'Pie (opcional)'} aria-label="Pie" oninput={(e) => cambiar(i, { pie: e.currentTarget.value || null })} />
      {/if}
    </section>
  {/each}

  <div class="flex flex-wrap items-center gap-2 pt-1">
    <span class="text-sm text-tinta-2">Agregar</span>
    {#each TIPOS_BLOQUE as t (t.tipo)}
      <Boton tam="sm" icono={t.icono} onclick={() => agregar(t.tipo)}>{t.etiqueta}</Boton>
    {/each}
  </div>
  <p class="text-xs leading-relaxed text-tinta-2">
    En el texto, una línea en blanco separa párrafos; «- » al empezar una línea hace una viñeta y «1. » un paso; **así** queda en negrita; [texto](manual:12) enlaza a la entrada 12 del manual y [texto](https://…) a una página.
  </p>
</div>

{#if eligiendo}
  <Biblioteca tipo={eligiendo.tipo} oncerrar={() => (eligiendo = null)} onelegir={alElegir} />
{/if}
