<script lang="ts">
  /**
   * Mi cuenta → Apariencia: el modo y los rasgos generales del diseño
   * (`lib/dominio/apariencia/ajustes.ts`). Cada cambio se ve al instante en
   * toda la app y se guarda en la cuenta. Las opciones con muestra se dibujan
   * con sus propios parámetros (`data-ap`), sin aplicarlas.
   */
  import { AJUSTES, GRUPOS, type Ajustes, type ClaveAjuste } from '#lib/dominio/apariencia/ajustes.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { apariencia, type Modo } from '#lib/estado/apariencia.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'

  const MODOS: { valor: Modo; texto: string; icono: string }[] = [
    { valor: 'claro', texto: 'Claro', icono: 'light-mode-outline' },
    { valor: 'oscuro', texto: 'Oscuro', icono: 'dark-mode-outline' },
    { valor: 'sistema', texto: 'Como el equipo', icono: 'contrast' },
  ]

  /** Los rasgos que se eligen viendo una muestra; los demás, con un segmentado. */
  const CON_MUESTRA: ReadonlySet<ClaveAjuste> = new Set([
    'acento',
    'tono',
    'fondo',
    'centro',
    'barras',
    'cabecera',
    'esquinas',
    'texto',
    'fuente',
    'iconoTam',
    'iconoPeso',
    'iconoGrado',
    'iconoOptico',
  ])
  const ZONAS: ReadonlySet<ClaveAjuste> = new Set(['centro', 'barras', 'cabecera'])
  const ICONOS: ReadonlySet<ClaveAjuste> = new Set(['iconoTam', 'iconoPeso', 'iconoGrado', 'iconoOptico'])
  /** La zona que resalta la muestra de un fondo. */
  const resalta = (clave: ClaveAjuste, zona: ClaveAjuste) => (clave === zona ? 'outline: 1.5px solid var(--jade); outline-offset: -1.5px; z-index: 1' : '')

  const estilo = (css: Record<string, string>) => Object.entries(css).map(([k, v]) => `${k}: ${v}`).join('; ')
  const muestra = (clave: ClaveAjuste, valor: unknown) => estilo((AJUSTES[clave].css as (v: unknown) => Record<string, string>)(valor))
  const opcionesDe = (clave: ClaveAjuste) => AJUSTES[clave].opciones as readonly { valor: string | number; etiqueta: string }[]
  const elegir = (clave: ClaveAjuste, valor: string | number) => apariencia.cambiarAjuste(clave, valor as Ajustes[typeof clave])

  /** Todo como se entregó el frontend, con «Deshacer» por si fue sin querer. */
  function porDefecto() {
    const antes = apariencia.restablecer()
    if (!antes) return
    avisos.mostrar('exito', 'La apariencia volvió a los valores por defecto.', 8000, { texto: 'Deshacer', hacer: () => apariencia.volverA(antes) })
  }

  /** Flechas dentro de un grupo de muestras, como en un grupo de radios. */
  function tecla(e: KeyboardEvent, clave: ClaveAjuste, i: number) {
    const paso = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!paso) return
    e.preventDefault()
    const opciones = opcionesDe(clave)
    const j = (i + paso + opciones.length) % opciones.length
    elegir(clave, opciones[j]!.valor)
    ;(e.currentTarget as HTMLElement).parentElement?.parentElement?.children[j]?.querySelector<HTMLElement>('button')?.focus()
  }

  const etiquetaElegida = (clave: ClaveAjuste) => opcionesDe(clave).find((o) => o.valor === apariencia.ajustes[clave])?.etiqueta
</script>

<div class="flex flex-col gap-8">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <p class="max-w-prose text-sm text-tinta-2">Se guarda en su cuenta: la verá igual en otro equipo y en la app del teléfono.</p>
    <Boton variante="normal" tam="sm" icono="restart-alt" disabled={apariencia.porDefecto} title="Modo «Como el equipo» y todos los ajustes como se entregó el sistema" onclick={porDefecto}>Valores por defecto</Boton>
  </div>

  <!-- La muestra: las piezas de siempre, con lo elegido. -->
  <div class="rounded-lg border border-linea bg-anden p-4" aria-label="Vista previa" role="group">
    <div class="flex flex-wrap items-center gap-x-5 gap-y-3 rounded-md border border-linea bg-papel p-4 shadow-sm">
      <p class="flex flex-col">
        <span class="letrero text-3xl font-bold">Q 1,280</span>
        <span class="text-xs text-tinta-3">vendido hoy</span>
      </p>
      <label class="flex min-w-40 flex-1 flex-col gap-1 text-sm">
        <span class="text-tinta-2">Pasajero</span>
        <input class="h-9 rounded-md border border-linea-2 bg-papel px-3 text-tinta placeholder:text-tinta-3" placeholder="Nombre y apellido" tabindex="-1" readonly />
      </label>
      <div class="flex items-center gap-2">
        <span class="rounded-full bg-jade-suave px-2.5 py-1 text-xs font-medium text-tinta">Elegido</span>
        <span class="inline-flex h-9 items-center rounded-md border border-linea-2 px-3 text-sm">Cancelar</span>
        <span class="inline-flex h-9 items-center rounded-md bg-jade px-3 text-sm font-medium text-sobre-jade">Vender</span>
      </div>
    </div>
  </div>

  <section class="flex flex-col gap-3" aria-labelledby="ap-modo">
    <h3 id="ap-modo" class="font-medium">Modo</h3>
    <div class="grid max-w-md grid-cols-3 gap-2" role="radiogroup" aria-labelledby="ap-modo">
      {#each MODOS as m (m.valor)}
        <button
          type="button"
          role="radio"
          aria-checked={apariencia.modo === m.valor}
          class="flex flex-col items-center gap-2 rounded-lg border py-4 text-sm {apariencia.modo === m.valor ? 'border-jade bg-jade-suave text-tinta' : 'border-linea text-tinta-2 hover:bg-realce'}"
          onclick={() => apariencia.cambiar(m.valor)}>
          <Icono nombre={m.icono} tam={24} />{m.texto}
        </button>
      {/each}
    </div>
  </section>

  {#each GRUPOS as g (g.titulo)}
    <section class="flex flex-col" aria-labelledby="ap-{g.titulo}">
      <h3 id="ap-{g.titulo}" class="border-b border-linea pb-2 font-medium">{g.titulo}</h3>
      {#each g.claves as clave (clave)}
        {@const d = AJUSTES[clave]}
        <div class="grid grid-cols-1 gap-3 border-b border-linea py-4 @xl/seccion:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] @xl/seccion:gap-6">
          <div>
            <p id="ap-{clave}" class="text-sm font-medium">{d.titulo}</p>
            <p class="text-sm text-tinta-2">{d.descripcion}</p>
          </div>
          <div class="flex items-center">
            {#if CON_MUESTRA.has(clave)}
              <div class="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="ap-{clave}">
                {#each opcionesDe(clave) as o, i (o.valor)}
                  {@const elegida = apariencia.ajustes[clave] === o.valor}
                  <div data-ap style={muestra(clave, o.valor)}>
                    <button
                      type="button"
                      role="radio"
                      aria-checked={elegida}
                      aria-label={clave === 'acento' ? o.etiqueta : undefined}
                      title={clave === 'acento' ? o.etiqueta : undefined}
                      tabindex={elegida ? 0 : -1}
                      onkeydown={(e) => tecla(e, clave, i)}
                      class="flex flex-col items-center gap-1.5 rounded-md border p-1.5 text-xs {elegida ? 'border-jade bg-jade-suave/60 text-tinta' : 'border-linea text-tinta-2 hover:bg-realce'}"
                      onclick={() => elegir(clave, o.valor)}>
                      {#if clave === 'acento'}
                        <span class="size-7 rounded-full" style="background: var(--jade)"></span>
                      {:else if clave === 'tono' || clave === 'fondo'}
                        <span class="flex h-9 w-14 items-end rounded-sm p-1.5" style="background: var(--anden); box-shadow: inset 0 0 0 1px var(--linea)">
                          <span class="flex h-5 w-full flex-col justify-center gap-1 rounded-[2px] px-1" style="background: var(--papel); box-shadow: 0 0 0 1px var(--linea)">
                            <span class="h-0.5 w-3/4 rounded-full" style="background: var(--tinta)"></span>
                            <span class="h-0.5 w-1/2 rounded-full" style="background: var(--tinta-3)"></span>
                          </span>
                        </span>
                      {:else if ZONAS.has(clave)}
                        <span class="flex h-9 w-14 overflow-hidden rounded-sm" style="box-shadow: inset 0 0 0 1px var(--linea)">
                          <span class="relative w-3.5" style="background: var(--fondo-barras); box-shadow: 1px 0 0 var(--linea); {resalta(clave, 'barras')}"></span>
                          <span class="flex flex-1 flex-col">
                            <span class="relative h-2.5" style="background: var(--fondo-cabecera); box-shadow: 0 1px 0 var(--linea); {resalta(clave, 'cabecera')}"></span>
                            <span class="relative flex-1 p-1" style="background: var(--fondo-centro); {resalta(clave, 'centro')}">
                              <span class="block h-full rounded-[2px]" style="background: var(--papel); box-shadow: 0 0 0 1px var(--linea)"></span>
                            </span>
                          </span>
                        </span>
                      {:else if ICONOS.has(clave)}
                        <span class="flex h-9 min-w-14 items-center justify-center gap-1 px-1 text-tinta">
                          <Icono nombre="home-outline" tam={clave === 'iconoOptico' ? 24 : 20} /><Icono nombre="search" tam={clave === 'iconoOptico' ? 24 : 20} /><Icono nombre="settings-outline" tam={clave === 'iconoOptico' ? 24 : 20} />
                        </span>
                      {:else if clave === 'esquinas'}
                        <span class="flex h-9 w-14 items-center justify-center">
                          <span class="h-6 w-11 border-2 border-jade bg-papel" style="border-radius: calc(7px * var(--ap-esquinas))"></span>
                        </span>
                      {:else if clave === 'texto'}
                        <span class="flex h-9 w-14 items-center justify-center leading-none text-tinta" style="font-size: var(--ap-texto)">Aa</span>
                      {:else if clave === 'fuente'}
                        <span class="flex h-9 w-20 items-center justify-center text-lg leading-none text-tinta" style="font-family: var(--ap-fuente)">Aa Bb</span>
                      {/if}
                      {#if clave !== 'acento'}<span class="px-1">{o.etiqueta}</span>{/if}
                    </button>
                  </div>
                {/each}
              </div>
              {#if clave === 'acento'}<span class="ml-3 text-sm text-tinta-2">{etiquetaElegida(clave)}</span>{/if}
            {:else}
              <Segmentado opciones={opcionesDe(clave).map((o) => ({ id: o.valor, nombre: o.etiqueta }))} valor={apariencia.ajustes[clave]} onelegir={(v) => elegir(clave, v)} etiqueta={d.titulo} class="max-w-full overflow-x-auto" />
            {/if}
          </div>
        </div>
      {/each}
    </section>
  {/each}

  <div class="flex justify-end">
    <Boton variante="quieto" tam="sm" icono="restart-alt" disabled={apariencia.porDefecto} onclick={porDefecto}>Valores por defecto</Boton>
  </div>
</div>
