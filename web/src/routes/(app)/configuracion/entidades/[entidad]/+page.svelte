<script lang="ts">
  /**
   * Configuración de una entidad (ADR-010, ADR-043): las columnas del
   * listado, en cada una de sus configuraciones por roles, con sus opciones,
   * y los campos del formulario. Crear, renombrar, cambiar los roles y
   * eliminar una configuración del listado se guarda en el acto; columnas,
   * opciones y campos, con «Guardar cambios».
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import {
    cambiarVisible,
    huellaFormulario,
    huellaListado,
    leerTamanos,
    mover,
    opcionesPayload,
    ordenar,
    columnaPayload,
    campoPayload,
    TIPOS,
    type CampoFormularioDto,
    type ColumnaDto,
    type ConfigListadoDto,
    type ConfigsListadoDto,
    type OpcionesListado,
    type RolOpcion,
  } from '#lib/dominio/entidades/editorConfiguracion.ts'
  import { entidadDeSlug } from '#lib/dominio/entidades/listado.ts'
  import { fetchConfiguracion } from '#lib/entidades/api.ts'
  import * as api from '#lib/entidades/configuracionApi.ts'
  import { esquema } from '#lib/entidades/esquema.svelte.ts'
  import FilaCampoConfig from '#lib/entidades/FilaCampoConfig.svelte'
  import ListadoDialogo from '#lib/entidades/ListadoDialogo.svelte'
  import { olvidarVista } from '#lib/entidades/vistas.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'

  const slug = $derived(page.params.entidad ?? '')
  const entidad = $derived(entidadDeSlug(slug))

  let cargando = $state(true)
  let error = $state('')
  let pestana = $state<'listado' | 'formulario'>('listado')
  let guardando = $state(false)

  let campos = $state<CampoFormularioDto[]>([])
  let huellaCampos = $state('')
  let configs = $state.raw<ConfigListadoDto[]>([])
  let roles = $state.raw<RolOpcion[]>([])
  let listadoId = $state<number | null>(null)
  /** La configuración del listado que le toca a quien edita (la que ve en /lista). */
  let suya = $state<number | null>(null)
  let columnas = $state<ColumnaDto[]>([])
  let opciones = $state<OpcionesListado>({})
  let huellaColumnas = $state('')
  let textoTamanos = $state('')
  let errores = $state<string[]>([])
  /** Cambia con cada carga para que las filas vuelvan a leer su texto. */
  let version = $state(0)

  let dialogo = $state<'crear' | 'editar' | null>(null)
  let confirmando = $state<{ tipo: 'recargar' } | { tipo: 'salir'; url: string } | { tipo: 'listado'; id: number } | { tipo: 'eliminar' } | null>(null)
  let sinPreguntar = false
  let arrastre = $state<{ desde: number; sobre: number | null } | null>(null)

  const listado = $derived(configs.find((c) => c.id === listadoId) ?? null)
  const sucioListado = $derived(huellaColumnas !== '' && huellaColumnas !== huellaListado(columnas, opciones))
  const sucioCampos = $derived(huellaCampos !== '' && huellaCampos !== huellaFormulario(campos))
  const sucio = $derived(sucioListado || sucioCampos)
  const tamanosMal = $derived(leerTamanos(textoTamanos) === null)
  const malos = $derived(errores.length + (tamanosMal ? 1 : 0))
  const volverA = $derived(esquema.buscar(entidad)?.queryCollection ? enlace('entity-list', { entity: slug }) : enlace('administracion'))

  const nombreRol = (id: number) => {
    const r = roles.find((x) => x.id === id)
    return r ? (r.descripcion ?? r.nombre) : `Rol ${id}`
  }
  const detalle = (c: ConfigListadoDto | null) => {
    if (!c) return ''
    const quienes = c.porDefecto ? 'Por defecto: la ven los usuarios sin un rol asociado a otra.' : `La ven: ${c.roles.map(nombreRol).join(', ')}.`
    if (suya === null || configs.length < 2) return quienes
    return `${quienes} ${c.id === suya ? 'Es la que ves tú.' : `Tú ves «${configs.find((x) => x.id === suya)?.nombre ?? 'otra'}»: los cambios en esta no se notan en tu listado.`}`
  }

  function ponerCampos(c: CampoFormularioDto[] | undefined) {
    campos = ordenar(c)
    huellaCampos = huellaFormulario(campos)
  }

  function ponerListados(d: ConfigsListadoDto, editar?: number | null) {
    const id = editar === undefined ? listadoId : editar
    configs = d.configuraciones
    roles = d.roles
    const elegida = configs.find((c) => c.id === id) ?? configs.find((c) => c.porDefecto) ?? configs[0] ?? null
    listadoId = elegida?.id ?? null
    columnas = ordenar(elegida?.collectionFieldConfig)
    opciones = { ...elegida?.listOptions }
    textoTamanos = (opciones.pageSizes ?? []).join(', ')
    huellaColumnas = elegida ? huellaListado(columnas, opciones) : ''
    version++
  }

  let pedido = 0
  async function cargar(e: string) {
    const n = ++pedido
    cargando = true
    error = ''
    try {
      const [clases] = await Promise.all([api.fetchEntidadesConfigurables(), esquema.asegurar()])
      if (!clases.includes(e)) throw new Error(`${e} no tiene configuración guardada.`)
      const [config, listados, vigente] = await Promise.all([api.fetchConfiguracionEntidad(e), api.fetchListados(e), fetchConfiguracion(e)])
      if (n !== pedido) return
      if (!config) throw new Error(`${e} no tiene configuración guardada.`)
      ponerCampos(config.formFields)
      // Abre la que se ve en el listado de quien edita: lo que cambie ahí lo ve al volver.
      suya = vigente?.listConfig?.id ?? null
      ponerListados(listados, suya)
    } catch (err) {
      if (n !== pedido) return
      error = textoDeError(err)
      huellaCampos = huellaColumnas = ''
    } finally {
      if (n === pedido) cargando = false
    }
  }
  $effect(() => {
    void cargar(entidad)
  })

  beforeNavigate((nav) => {
    if (sinPreguntar || !sucio || nav.type === 'leave' || !nav.to) return
    nav.cancel()
    confirmando = { tipo: 'salir', url: nav.to.url.pathname + nav.to.url.search }
  })

  async function salir(url: string) {
    confirmando = null
    sinPreguntar = true
    try {
      await goto(url)
    } finally {
      sinPreguntar = false
    }
  }

  function marcarError(clave: string, mal: boolean) {
    const tiene = errores.includes(clave)
    if (mal && !tiene) errores = [...errores, clave]
    else if (!mal && tiene) errores = errores.filter((x) => x !== clave)
  }

  function tamanos(texto: string) {
    textoTamanos = texto
    const v = leerTamanos(texto)
    if (v !== null) opciones.pageSizes = v
  }

  function elegirListado(id: number) {
    if (id === listadoId) return
    if (sucioListado) confirmando = { tipo: 'listado', id }
    else ponerListados({ configuraciones: configs, roles }, id)
  }

  /** Cambiar roles, crear o eliminar puede cambiar cuál le toca a quien edita. */
  async function actualizarSuya() {
    suya = (await fetchConfiguracion(entidad))?.listConfig?.id ?? null
  }

  async function guardarListadoDatos(datos: { nombre: string; roles: number[] }) {
    if (dialogo === 'crear') {
      const r = await api.crearListado(entidad, { ...datos, desde: listadoId ?? undefined })
      ponerListados(r, r.creada)
      avisos.exito(`Configuración «${datos.nombre}» creada.`)
    } else if (listadoId !== null) {
      const r = await api.guardarListado(entidad, listadoId, datos)
      // Conserva las columnas y opciones sin guardar.
      configs = r.configuraciones
      roles = r.roles
      avisos.exito('Configuración guardada.')
    }
    void actualizarSuya()
  }

  async function eliminarListado() {
    const c = listado
    if (!c) return
    guardando = true
    try {
      ponerListados(await api.eliminarListado(entidad, c.id), null)
      avisos.exito(`Configuración «${c.nombre}» eliminada.`)
      void actualizarSuya()
      confirmando = null
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      guardando = false
    }
  }

  async function guardar() {
    if (!sucio || malos || guardando) return
    guardando = true
    try {
      if (sucioCampos) ponerCampos((await api.guardarCamposFormulario(entidad, campos.map(campoPayload))).formFields)
      if (sucioListado && listadoId !== null) {
        ponerListados(await api.guardarListado(entidad, listadoId, { columnas: columnas.map(columnaPayload), listOptions: opcionesPayload(opciones) }))
      }
      version++
      // El listado vuelve a abrir con lo configurado (filas por página, densidad, filtros y orden).
      olvidarVista(entidad)
      avisos.exito(`Configuración de ${entidad} guardada.`)
    } catch (e) {
      avisos.error(`No se guardó: ${textoDeError(e)}`)
    } finally {
      guardando = false
    }
  }

  function soltar(lista: 'listado' | 'formulario', hasta: number) {
    if (!arrastre) return
    if (lista === 'listado') columnas = mover(columnas, arrastre.desde, hasta)
    else campos = mover(campos, arrastre.desde, hasta)
    arrastre = null
  }

  const SI_NO = [
    { valor: '', etiqueta: 'Como siempre (sí)' },
    { valor: 'true', etiqueta: 'Sí' },
    { valor: 'false', etiqueta: 'No' },
  ]
  type Booleana = 'selectable' | 'create' | 'edit' | 'delete' | 'inlineEdit'
  const BOOLEANAS: Array<[Booleana, string]> = [
    ['create', 'Botón Nuevo'],
    ['edit', 'Editar en cada fila'],
    ['delete', 'Eliminar en cada fila'],
    ['selectable', 'Botón Seleccionar'],
    ['inlineEdit', 'Edición en línea'],
  ]
  const leerSiNo = (v: unknown) => (v === true ? 'true' : v === false ? 'false' : '')
  const etiqueta = 'flex flex-col gap-1 text-xs text-tinta-3'
</script>

{#snippet lista(tipo: 'listado' | 'formulario')}
  {@const filas = tipo === 'listado' ? columnas : campos}
  {#if !filas.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">{tipo === 'listado' ? 'Esta configuración no tiene columnas.' : 'La entidad no tiene campos de formulario.'}</p>
  {:else}
    <p class="text-sm text-tinta-2">Arrastra una fila o usa sus flechas para cambiar el orden. Las ocultas quedan al final.</p>
    <ol class="flex flex-col gap-2" aria-label={tipo === 'listado' ? 'Columnas del listado' : 'Campos del formulario'}>
      {#each filas as f, i (`${version}-${f.id}`)}
        <li
          ondragover={(e) => {
            if (!arrastre) return
            e.preventDefault()
            if (arrastre.sobre !== i) arrastre.sobre = i
          }}
          ondrop={(e) => (e.preventDefault(), soltar(tipo, i))}>
          {#if tipo === 'listado'}
            <FilaCampoConfig
              bind:fila={columnas[i]!}
              indice={i}
              total={filas.length}
              variante="listado"
              arrastrando={arrastre?.desde === i}
              destino={arrastre !== null && arrastre.sobre === i && arrastre.desde !== i}
              onvisible={(v) => (columnas = cambiarVisible(columnas, i, v))}
              onmover={(h) => (columnas = mover(columnas, i, h))}
              onerror={marcarError}
              onarrastre={(fase) => (arrastre = fase === 'inicio' ? { desde: i, sobre: null } : null)} />
          {:else}
            <FilaCampoConfig
              bind:fila={campos[i]!}
              indice={i}
              total={filas.length}
              variante="formulario"
              arrastrando={arrastre?.desde === i}
              destino={arrastre !== null && arrastre.sobre === i && arrastre.desde !== i}
              onvisible={(v) => (campos = cambiarVisible(campos, i, v))}
              onmover={(h) => (campos = mover(campos, i, h))}
              onerror={marcarError}
              onarrastre={(fase) => (arrastre = fase === 'inicio' ? { desde: i, sobre: null } : null)} />
          {/if}
        </li>
      {/each}
    </ol>
  {/if}
{/snippet}

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-24 lg:px-8">
  <div class="flex flex-wrap items-center gap-3">
    {#if volverA}<Boton variante="quieto" tam="sm" icono="arrow-back" href={volverA}>{volverA.startsWith('/lista') ? 'Listado' : 'Administración'}</Boton>{/if}
    <p class="text-lg font-semibold">{entidad}</p>
    <span class="flex-1"></span>
    {#if !cargando && !error}
      <Segmentado etiqueta="Qué configurar" opciones={[{ id: 'listado', nombre: `Listado (${columnas.length})` }, { id: 'formulario', nombre: `Formulario (${campos.length})` }]} valor={pestana} onelegir={(p) => (pestana = p as 'listado' | 'formulario')} />
    {/if}
  </div>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if cargando}
    <div class="h-24 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    <div class="h-96 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if pestana === 'listado'}
    <section class="flex flex-wrap items-end gap-3 rounded-lg border border-linea bg-papel p-4" aria-label="Configuración del listado">
      <label class="{etiqueta} min-w-56 flex-1 @3xl:max-w-80">
        Configuración del listado
        <select class={seleccion} value={listadoId} onchange={(e) => elegirListado(Number(e.currentTarget.value))}>
          {#each configs as c, i (c.id)}<option value={c.id}>{i + 1}. {c.nombre}</option>{/each}
        </select>
      </label>
      <p class="min-w-48 flex-1 pb-2 text-sm text-tinta-2">{detalle(listado)}</p>
      <div class="flex flex-wrap gap-2">
        <Boton tam="sm" icono="add" onclick={() => (dialogo = 'crear')}>Nueva</Boton>
        <Boton tam="sm" icono="group-outline" disabled={!listado} onclick={() => (dialogo = 'editar')}>Nombre y roles</Boton>
        <Boton tam="sm" variante="quieto" icono="delete-outline" class="text-rojo" disabled={!listado || listado.porDefecto} title={listado?.porDefecto ? 'La por defecto no se elimina' : undefined} onclick={() => (confirmando = { tipo: 'eliminar' })}>Eliminar</Boton>
      </div>
    </section>

    <details class="group rounded-lg border border-linea bg-papel">
      <summary class="cursor-pointer list-none px-4 py-3 text-sm font-medium select-none">
        <span class="inline-block transition-transform group-open:rotate-90" aria-hidden="true">›</span> Opciones del listado
        <span class="ml-2 text-xs font-normal text-tinta-3">Lo que dejes como siempre no se guarda.</span>
      </summary>
      <div class="grid gap-4 border-t border-linea p-4 @2xl:grid-cols-3 @5xl:grid-cols-4">
        <label class={etiqueta}>
          Filas por página
          <input type="number" class={control} min="1" max="500" placeholder="25" value={opciones.pageSize ?? ''} oninput={(e) => (opciones.pageSize = e.currentTarget.value ? e.currentTarget.valueAsNumber : undefined)} />
        </label>
        <label class="{etiqueta} {tamanosMal ? 'text-rojo' : ''}">
          Opciones de filas{tamanosMal ? ': enteros de 1 a 500' : ''}
          <input class={control} placeholder="10, 25, 50, 100" aria-invalid={tamanosMal} value={textoTamanos} oninput={(e) => tamanos(e.currentTarget.value)} />
        </label>
        <label class={etiqueta}>
          Densidad
          <select class={seleccion} bind:value={() => opciones.density ?? '', (v) => (opciones.density = (v || undefined) as OpcionesListado['density'])}>
            <option value="">Como siempre (normal)</option>
            <option value="compact">Compacta</option>
            <option value="normal">Normal</option>
            <option value="comfortable">Amplia</option>
          </select>
        </label>
        <label class={etiqueta}>
          Con varios filtros
          <select class={seleccion} bind:value={() => opciones.filterMode ?? '', (v) => (opciones.filterMode = (v || undefined) as OpcionesListado['filterMode'])}>
            <option value="">Como siempre (cualquiera)</option>
            <option value="or">Basta con cualquiera</option>
            <option value="and">Deben cumplirse todos</option>
          </select>
        </label>
        {#each BOOLEANAS as [clave, nombre] (clave)}
          <label class={etiqueta}>
            {nombre}
            <select class={seleccion} value={leerSiNo(opciones[clave])} onchange={(e) => (opciones[clave] = e.currentTarget.value === '' ? undefined : e.currentTarget.value === 'true')}>
              {#each SI_NO as o (o.valor)}<option value={o.valor}>{o.etiqueta}</option>{/each}
            </select>
          </label>
        {/each}
      </div>
    </details>

    {@render lista('listado')}
  {:else}
    {@render lista('formulario')}
  {/if}
</div>

<datalist id="tipos-campo">{#each TIPOS as t (t)}<option value={t}></option>{/each}</datalist>

{#if !cargando && !error && (sucio || malos)}
  <div class="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 px-4 lg:bottom-4 lg:left-auto lg:px-8">
    <div class="mx-auto flex max-w-6xl flex-wrap items-center justify-end gap-2 rounded-lg border border-linea bg-papel/95 p-3 shadow-lg backdrop-blur">
      <span class="mr-auto text-sm {malos ? 'text-rojo' : 'text-ambar'}">
        {malos ? `${malos === 1 ? 'Un valor no es válido' : `${malos} valores no son válidos`}: corrígelos para guardar.` : `Sin guardar: ${[sucioListado ? 'listado' : '', sucioCampos ? 'formulario' : ''].filter(Boolean).join(' y ')}.`}
      </span>
      <Boton variante="quieto" disabled={guardando} onclick={() => (confirmando = { tipo: 'recargar' })}>Descartar</Boton>
      <Boton variante="principal" icono="save-outline" ocupado={guardando} disabled={!sucio || malos > 0} onclick={guardar}>Guardar cambios</Boton>
    </div>
  </div>
{/if}

{#if dialogo}
  <ListadoDialogo modo={dialogo} actual={listado} configuraciones={configs} {roles} onguardar={guardarListadoDatos} oncerrar={() => (dialogo = null)} />
{/if}

{#if confirmando?.tipo === 'recargar'}
  <Confirmar titulo="¿Descartar los cambios?" accion="Descartar" variante="peligro" onaceptar={() => ((confirmando = null), void cargar(entidad))} oncerrar={() => (confirmando = null)}>
    Se vuelve a cargar la configuración guardada.
  </Confirmar>
{:else if confirmando?.tipo === 'salir'}
  {@const url = confirmando.url}
  <Confirmar titulo="¿Salir sin guardar?" accion="Salir" variante="peligro" onaceptar={() => salir(url)} oncerrar={() => (confirmando = null)}>
    Se pierden los cambios de {entidad}.
  </Confirmar>
{:else if confirmando?.tipo === 'listado'}
  {@const id = confirmando.id}
  <Confirmar titulo="¿Cambiar de configuración?" accion="Descartar y cambiar" variante="peligro" onaceptar={() => ((confirmando = null), ponerListados({ configuraciones: configs, roles }, id))} oncerrar={() => (confirmando = null)}>
    Se pierden los cambios de «{listado?.nombre}».
  </Confirmar>
{:else if confirmando?.tipo === 'eliminar' && listado}
  <Confirmar titulo="¿Eliminar «{listado.nombre}»?" accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={eliminarListado} oncerrar={() => (confirmando = null)}>
    Sus roles pasan a ver la configuración por defecto.
  </Confirmar>
{/if}
