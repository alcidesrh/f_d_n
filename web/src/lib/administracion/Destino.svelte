<script lang="ts">
  /**
   * A dónde lleva un enlace: una pantalla de la aplicación con sus parámetros
   * (la entidad, de una lista) o un path escrito a mano (`/reporte/ventas?dias=7`
   * o una dirección http/https). Con `opcional`, también «Ninguno».
   */
  import { onMount } from 'svelte'
  import { destinoValido } from '#lib/dominio/administracion/disposicion.ts'
  import type { Destino } from '#lib/dominio/administracion/tipos.ts'
  import { slugDeEntidad } from '#lib/dominio/entidades/listado.ts'
  import { esquema } from '#lib/entidades/esquema.svelte.ts'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { existe, parametrosDe, RUTAS } from './destinos.ts'

  type Modo = 'ruta' | 'path' | 'ninguno'
  let { id, titulo, valor, oncambio, opcional = false }: { id: string; titulo: string; valor: Destino | null; oncambio: (d: Destino | null) => void; opcional?: boolean } = $props()

  onMount(() => void esquema.asegurar().catch(() => {}))

  const entidades = $derived(
    Object.values(esquema.entidades)
      .filter((e) => e.queryCollection)
      .map((e) => ({ valor: slugDeEntidad(e.name), nombre: e.name }))
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
  )
  const modos = $derived<Array<{ id: Modo; nombre: string }>>([{ id: 'ruta', nombre: 'Pantalla' }, { id: 'path', nombre: 'Dirección' }, ...(opcional ? [{ id: 'ninguno' as const, nombre: 'Ninguno' }] : [])])
  const modo = $derived<Modo>(valor && valor.path !== null && valor.path !== undefined && !valor.ruta ? 'path' : valor || !opcional ? 'ruta' : 'ninguno')
  const parametros = $derived(parametrosDe(valor?.ruta))
  const rota = $derived(!!valor?.ruta && !existe(valor.ruta))

  function elegirModo(m: Modo) {
    if (m === 'ninguno') oncambio(null)
    else if (m === 'path') oncambio({ ruta: null, parametros: {}, path: '' })
    else oncambio({ ruta: '', parametros: {}, path: null })
  }

  /** Conserva los parámetros que la nueva pantalla también tiene (la entidad, de lista a formulario). */
  function elegirRuta(nombre: string) {
    const antes = valor?.parametros ?? {}
    oncambio({ ruta: nombre, parametros: Object.fromEntries(parametrosDe(nombre).filter((p) => antes[p.nombre]).map((p) => [p.nombre, antes[p.nombre]!])), path: null })
  }

  function ponerParametro(nombre: string, v: string) {
    if (!valor) return
    const p = { ...valor.parametros }
    if (v) p[nombre] = v
    else delete p[nombre]
    oncambio({ ...valor, parametros: p })
  }
</script>

<div class="flex flex-col gap-2">
  <Segmentado etiqueta="{titulo}: tipo de destino" opciones={modos} valor={modo} onelegir={elegirModo} class="self-start" />
  {#if modo === 'ruta'}
    <select {id} class="{seleccion} {rota ? 'border-rojo' : ''}" aria-label="{titulo}: pantalla" value={valor?.ruta ?? ''} onchange={(e) => elegirRuta(e.currentTarget.value)}>
      <option value="" disabled>Elige una pantalla</option>
      {#if rota}<option value={valor?.ruta}>{valor?.ruta} (ya no existe)</option>{/if}
      {#each RUTAS as r (r.name)}<option value={r.name}>{r.titulo} ({r.path})</option>{/each}
    </select>
    {#if rota}<p class="text-sm text-rojo">La pantalla «{valor?.ruta}» ya no existe en la aplicación.</p>{/if}
    {#each parametros as p (p.nombre)}
      <div class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-2">
        <label for="{id}-{p.nombre}" class="truncate text-sm text-tinta-2">{p.nombre === 'entity' ? 'Entidad' : p.nombre}{p.opcional ? '' : ' *'}</label>
        {#if p.nombre === 'entity'}
          <select id="{id}-{p.nombre}" class={seleccion} value={valor?.parametros[p.nombre] ?? ''} onchange={(e) => ponerParametro(p.nombre, e.currentTarget.value)}>
            <option value="">{p.opcional ? 'Ninguna' : 'Elige una entidad'}</option>
            {#each entidades as e (e.valor)}<option value={e.valor}>{e.nombre}</option>{/each}
          </select>
        {:else}
          <input id="{id}-{p.nombre}" class={control} placeholder={p.opcional ? 'Opcional' : ''} value={valor?.parametros[p.nombre] ?? ''} oninput={(e) => ponerParametro(p.nombre, e.currentTarget.value)} />
        {/if}
      </div>
    {/each}
  {:else if modo === 'path'}
    <input {id} class="{control} {valor?.path && !destinoValido(valor) ? 'border-rojo' : ''}" placeholder="/reporte/ventas?dias=7" aria-label="{titulo}: dirección" value={valor?.path ?? ''} oninput={(e) => oncambio({ ruta: null, parametros: {}, path: e.currentTarget.value.trim() })} />
    <p class="text-sm text-tinta-3">Empieza con «/» (dentro de la aplicación) o es una dirección http o https, que abre en otra pestaña.</p>
  {/if}
</div>
