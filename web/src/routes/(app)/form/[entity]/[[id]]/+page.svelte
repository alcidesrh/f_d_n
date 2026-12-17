<script lang="ts">
  /**
   * El formulario de cualquier catálogo: `/form/bus` da de alta y
   * `/form/bus/12` edita. Lleva los campos que le tocan a quien lo abre
   * (ADR-043) o, sin configuración, los de la entidad; un alta acepta valores
   * de la URL (`?trayecto=3`). Con solo permiso de ver, se lee sin editar.
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import { page } from '$app/state'
  import { untrack } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { entityOfIri, itemIri } from '#lib/dominio/entidades/documentos.ts'
  import { aEntrada, camposDelFormulario, humanizar, validar, valoresDeLaUrl, valoresIniciales, type CampoFormulario } from '#lib/dominio/entidades/formulario.ts'
  import { entidadDeSlug, etiqueta, opcionesDelListado, tituloDeColumna } from '#lib/dominio/entidades/listado.ts'
  import type { EntitySchema } from '#lib/dominio/entidades/tipos.ts'
  import { crearRegistro, eliminarRegistro, fetchConfiguracion, fetchRegistro, guardarRegistro, olvidarOpciones, opcionesFijas, type Opcion } from '#lib/entidades/api.ts'
  import ControlCampo from '#lib/entidades/ControlCampo.svelte'
  import { esquema } from '#lib/entidades/esquema.svelte.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import SaldoAgencia from '#lib/agencia/SaldoAgencia.svelte'
  import Croquis from '#lib/croquis/Croquis.svelte'
  import EditorCroquis from '#lib/croquis/EditorCroquis.svelte'
  import { busIdNumerico, fetchCroquis, guardarCroquis, guardarPendiente, recuperarPendiente } from '#lib/croquis/api.ts'
  import type { ElementoCroquis } from '#lib/dominio/croquis/types.ts'

  /** Secciones de algunos catálogos además de sus campos, cada una en su pestaña. */
  const EXTRAS: Record<string, Array<{ id: string; nombre: string }>> = {
    Agencia: [{ id: 'saldo', nombre: 'Saldo' }],
    Bus: [{ id: 'croquis', nombre: 'Croquis' }],
  }

  const slug = $derived(page.params.entity ?? '')
  const nombre = $derived(entidadDeSlug(slug))
  const id = $derived(page.params.id ?? '')
  const modo = $derived<'crear' | 'editar'>(id ? 'editar' : 'crear')

  let entidad = $state.raw<EntitySchema | null>(null)
  /** La clase real del registro (una `Estacion` abierta como `Enclave`), con la que se guarda. */
  let duena = $state.raw<EntitySchema | null>(null)
  let campos = $state.raw<CampoFormulario[]>([])
  let fijas = $state.raw<Record<string, Opcion[]>>({})
  let valores = $state<Record<string, unknown>>({})
  let originales = ''
  let errores = $state<Record<string, string>>({})
  let nombreRegistro = $state('')
  let iri = $state('')
  let cargando = $state(true)
  let error = $state('')
  let errorGuardar = $state('')
  let guardando = $state(false)
  let borrar = $state(false)
  let saliendo = false
  let pestana = $state('datos')
  /** El croquis del bus: lo cargado y cómo va en el editor. */
  let croquisInicial = $state.raw<ElementoCroquis[] | null>(null)
  let croquis = $state.raw<{ croquis: ElementoCroquis[]; errores: boolean; modificado: boolean } | null>(null)
  let croquisError = $state('')
  let croquisRecuperado = $state(false)
  let pedido = 0

  const puedeEditar = $derived(entidad ? acceso.puedeRecurso(entidad.name, 'editar') && Boolean((duena ?? entidad)[modo === 'crear' ? 'create' : 'update']) : false)
  const puedeBorrar = $derived(entidad && modo === 'editar' ? opcionesDelListado(duena ?? entidad, null, { editar: true, eliminar: acceso.puedeRecurso(entidad.name, 'eliminar') }).eliminar : false)
  const catalogo = $derived(humanizar(nombre))
  const extras = $derived(entidad ? (EXTRAS[entidad.name] ?? []) : [])
  const conCroquis = $derived(extras.some((x) => x.id === 'croquis'))
  const idNumerico = $derived(id ? busIdNumerico(iri || id) : null)
  const cambiado = $derived(JSON.stringify(valores) !== originales || (conCroquis && !!croquis?.modificado))

  $effect(() => {
    const n = nombre
    const i = id
    untrack(() => preparar(n, i))
  })

  async function preparar(n: string, i: string) {
    const mio = ++pedido
    cargando = true
    error = ''
    errorGuardar = ''
    errores = {}
    entidad = null
    duena = null
    pestana = 'datos'
    croquisInicial = croquis = null
    croquisError = ''
    croquisRecuperado = false
    try {
      await esquema.asegurar()
      const e = esquema.buscar(n)
      if (!e) {
        error = 'Este catálogo no existe.'
        return
      }
      const m = i ? 'editar' : 'crear'
      if (!(i ? e.update ?? e.queryItem : e.create)) {
        error = i ? 'Este catálogo no se puede editar.' : 'En este catálogo no se pueden agregar registros.'
        return
      }
      const config = await fetchConfiguracion(e.name)
      const etiquetas = Object.fromEntries((config?.collectionFieldConfig ?? []).map((c) => [c.field, tituloDeColumna(c)]))
      // Sin mutación de edición (solo lectura), los campos de alta sirven de guía.
      const cs = camposDelFormulario(e, config?.formFields ?? [], e.update || !i ? m : 'crear', etiquetas)

      let registro: Record<string, unknown> | null = null
      let suIri = ''
      let suDuena: EntitySchema | null = null
      if (i) {
        suIri = itemIri(e, i)
        const pedir = [...new Set([...cs.map((c) => c.nombre), ...(e.scalarFields.includes('label') ? ['label'] : []), ...(e.scalarFields.includes('nombre') ? ['nombre'] : [])])]
        registro = await fetchRegistro(e, suIri, pedir)
        if (!registro) {
          error = `No existe el registro ${i} en ${humanizar(e.name).toLowerCase()}.`
          return
        }
        if (typeof registro.id === 'string') suIri = registro.id
        const d = entityOfIri(esquema.entidades, suIri)
        if (d && d.name !== e.name && d.update) suDuena = d
      }

      const pares = await Promise.all(cs.filter((c) => !c.destino).map(async (c) => [c.nombre, await opcionesFijas(e.name, c.nombre).catch(() => null)] as const))
      if (mio !== pedido) return

      let v = valoresIniciales(cs, registro)
      if (!i) v = { ...v, ...valoresDeLaUrl(cs, page.url.searchParams, (destino, x) => { const de = esquema.buscar(destino); return de ? itemIri(de, x) : x }) }
      entidad = e
      duena = suDuena
      iri = suIri
      campos = cs
      fijas = Object.fromEntries(pares.filter((p): p is readonly [string, Opcion[]] => p[1] !== null))
      valores = v
      originales = JSON.stringify(v)
      nombreRegistro = registro ? etiqueta(registro.label ?? registro.nombre) : ''
      if (EXTRAS[e.name]?.some((x) => x.id === 'croquis')) void cargarCroquis(i ? busIdNumerico(suIri || i) : null, mio)
    } catch (err) {
      if (mio !== pedido) return
      error = err instanceof HttpError && err.status === 403 ? 'Tu usuario no puede abrir este registro.' : textoDeError(err)
    } finally {
      if (mio === pedido) cargando = false
    }
  }

  async function cargarCroquis(bus: number | null, mio = pedido) {
    croquisError = ''
    const pendiente = bus === null ? null : recuperarPendiente(bus)
    if (pendiente || bus === null) {
      croquisRecuperado = !!pendiente
      croquisInicial = pendiente ?? []
      return
    }
    try {
      const c = await fetchCroquis(bus)
      if (mio === pedido) croquisInicial = c
    } catch (err) {
      if (mio === pedido) croquisError = `No se pudo cargar el croquis: ${textoDeError(err)}`
    }
  }

  function cambiar(campo: string, v: unknown) {
    valores[campo] = v
    if (errores[campo]) {
      const { [campo]: _, ...resto } = errores
      errores = resto
    }
  }

  async function guardar(otro = false) {
    const e = duena ?? entidad
    if (!e || guardando) return
    errores = validar(campos, valores)
    errorGuardar = ''
    if (Object.keys(errores).length) {
      pestana = 'datos'
      queueMicrotask(() => document.getElementById(`campo-${Object.keys(errores)[0]}`)?.focus())
      return
    }
    if (conCroquis && puedeEditar && (croquisError || croquis?.errores)) {
      pestana = 'croquis'
      errorGuardar = croquisError ? 'El croquis no se cargó: el bus no se puede guardar sin él.' : 'El croquis tiene errores, marcados en rojo: corrígelos antes de guardar.'
      return
    }
    guardando = true
    try {
      const input = aEntrada(campos, $state.snapshot(valores) as Record<string, unknown>, modo)
      const guardado = modo === 'crear' ? await crearRegistro(e, input) : await guardarRegistro(e, { ...input, id: iri })
      olvidarOpciones(e.name)
      if (entidad && entidad !== e) olvidarOpciones(entidad.name)
      originales = JSON.stringify(valores)
      if (conCroquis && croquis && (croquis.modificado || modo === 'crear') && croquis.croquis.length) {
        const bus = busIdNumerico(String(guardado.id ?? iri))
        try {
          croquisInicial = await guardarCroquis(bus, croquis.croquis)
          croquisRecuperado = false
        } catch (err) {
          if (modo === 'crear') {
            // El bus ya existe: se pasa a su edición sin perder el croquis.
            guardarPendiente(bus, croquis.croquis)
            avisos.error(`El bus se agregó, pero su croquis no se guardó: ${textoDeError(err)}`)
            saliendo = true
            await goto(`/form/${slug}/${bus}`)
          } else {
            pestana = 'croquis'
            errorGuardar = `Los datos del bus se guardaron, pero el croquis no: ${textoDeError(err)}`
          }
          return
        }
      }
      avisos.exito(modo === 'crear' ? 'Registro agregado.' : 'Cambios guardados.')
      if (otro) {
        const v = valoresIniciales(campos, null)
        valores = v
        originales = JSON.stringify(v)
        if (conCroquis) croquisInicial = []
        pestana = 'datos'
        document.getElementById(`campo-${campos[0]?.nombre}`)?.focus()
      } else {
        saliendo = true
        await goto(`/lista/${slug}`)
      }
    } catch (err) {
      errorGuardar = textoDeError(err)
    } finally {
      guardando = false
    }
  }

  async function eliminar() {
    const e = duena ?? entidad
    if (!e) return
    guardando = true
    try {
      await eliminarRegistro(e, iri)
      olvidarOpciones(e.name)
      avisos.exito('Registro eliminado.')
      borrar = false
      saliendo = true
      await goto(`/lista/${slug}`)
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      guardando = false
    }
  }

  beforeNavigate((nav) => {
    if (saliendo || !cambiado || !puedeEditar || nav.type === 'leave') return
    if (!confirm('Hay cambios sin guardar. ¿Salir sin guardarlos?')) nav.cancel()
  })

  function alSalirDeLaPagina(e: BeforeUnloadEvent) {
    if (cambiado && puedeEditar && !saliendo) e.preventDefault()
  }
</script>

<svelte:head><title>{modo === 'crear' ? `Nuevo registro de ${catalogo.toLowerCase()}` : nombreRegistro || catalogo} · Fuentes del Norte</title></svelte:head>

<svelte:window onbeforeunload={alSalirDeLaPagina} />

<div class="@container mx-auto flex w-full {pestana === 'croquis' ? 'max-w-7xl' : 'max-w-4xl'} flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-col gap-1">
    <a href="/lista/{slug}" class="text-sm text-tinta-2 hover:text-jade">{catalogo}</a>
    <h1 class="letrero text-3xl font-bold">
      {#if modo === 'crear'}Nuevo registro{:else if nombreRegistro}{nombreRegistro}{:else}Registro {id}{/if}
    </h1>
    {#if entidad && !puedeEditar && !cargando}<p class="text-sm text-tinta-2">Puedes ver este registro, pero tu usuario no puede cambiarlo.</p>{/if}
  </header>

  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo">{error}</p>
  {:else if cargando}
    <div class="grid grid-cols-1 gap-5 @2xl:grid-cols-2" aria-hidden="true">
      {#each [0, 1, 2, 3, 4, 5] as i (i)}<div class="flex flex-col gap-2"><div class="h-4 w-24 rounded bg-realce"></div><div class="h-10 animate-pulse rounded-md bg-realce"></div></div>{/each}
    </div>
  {:else if entidad}
    {#if campos.length === 0}
      <p class="text-tinta-2">Este catálogo no tiene campos para editar.</p>
    {:else}
      {#if extras.length}
        <Segmentado etiqueta="Qué ver del registro" class="self-start" opciones={[{ id: 'datos', nombre: 'Datos' }, ...extras]} valor={pestana} onelegir={(p) => (pestana = p)} />
      {/if}
      <form id="form-entidad" class:hidden={pestana !== 'datos'} novalidate onsubmit={(e) => (e.preventDefault(), guardar())}>
        <fieldset disabled={!puedeEditar} class="grid grid-cols-1 gap-x-6 gap-y-5 rounded-lg border border-linea bg-papel p-5 @2xl:grid-cols-2">
          <legend class="sr-only">Datos del registro</legend>
          {#each campos as c (c.nombre)}
            <Campo etiqueta="{c.etiqueta}{c.requerido ? ' *' : ''}" para="campo-{c.nombre}" error={errores[c.nombre]} ayuda={c.control === 'clave' && modo === 'editar' ? 'Déjala vacía para no cambiarla.' : c.control === 'lista' ? 'Un valor por línea.' : undefined} class={c.ancho ? '@2xl:col-span-2' : ''}>
              <ControlCampo campo={c} valor={valores[c.nombre]} id="campo-{c.nombre}" invalido={Boolean(errores[c.nombre])} fijas={fijas[c.nombre] ?? null} oncambio={(v) => cambiar(c.nombre, v)} />
            </Campo>
          {/each}
          {#if campos.some((c) => c.requerido)}<p class="text-xs text-tinta-3 @2xl:col-span-2">* Obligatorio</p>{/if}
        </fieldset>
      </form>
      {#if conCroquis}
        <section class:hidden={pestana !== 'croquis'} aria-label="Croquis del bus">
          {#if croquisError}
            <div class="flex flex-wrap items-center gap-3 rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">
              <span class="flex-1">{croquisError}</span>
              <Boton tam="sm" variante="quieto" onclick={() => cargarCroquis(idNumerico)}>Reintentar</Boton>
            </div>
          {:else if croquisInicial === null}
            <div class="h-96 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
          {:else if puedeEditar}
            {#if croquisRecuperado}<p class="mb-3 rounded-md bg-ambar-suave p-3 text-sm text-ambar">Este croquis no llegó a guardarse. Revísalo y vuelve a guardar.</p>{/if}
            <EditorCroquis inicial={croquisInicial} busId={idNumerico} oncambio={(c) => (croquis = c)} />
          {:else if croquisInicial.length}
            <div class="rounded-lg border border-linea bg-papel p-5"><Croquis elementos={croquisInicial} /></div>
          {:else}
            <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Este bus todavía no tiene croquis.</p>
          {/if}
        </section>
      {/if}
      {#if extras.some((x) => x.id === 'saldo')}
        <section class:hidden={pestana !== 'saldo'} aria-label="Saldo de la agencia">
          <SaldoAgencia agenciaId={modo === 'editar' ? idNumerico : null} />
        </section>
      {/if}
      {#if errorGuardar}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{errorGuardar}</p>{/if}
    {/if}
  {/if}
</div>

{#if entidad && !error && !cargando && campos.length}
  <div class="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 border-t border-linea bg-papel/95 backdrop-blur lg:bottom-0 lg:pb-[env(safe-area-inset-bottom)]" role="toolbar" aria-label="Acciones del registro">
    <div class="mx-auto flex {pestana === 'croquis' ? 'max-w-7xl' : 'max-w-4xl'} flex-wrap items-center justify-between gap-2 px-4 py-3 lg:px-8">
      <div>
        {#if puedeBorrar}<Boton variante="peligro" icono="delete-outline" disabled={guardando} onclick={() => (borrar = true)}>Eliminar</Boton>{/if}
      </div>
      <div class="flex flex-wrap items-center justify-end gap-2">
        <Boton variante="quieto" href="/lista/{slug}">{puedeEditar ? 'Cancelar' : 'Volver'}</Boton>
        {#if puedeEditar}
          {#if modo === 'crear'}<Boton variante="normal" disabled={guardando} onclick={() => guardar(true)}>Agregar y seguir</Boton>{/if}
          <Boton variante="principal" type="submit" form="form-entidad" ocupado={guardando} disabled={modo === 'editar' && !cambiado}>{modo === 'crear' ? 'Agregar' : 'Guardar cambios'}</Boton>
        {/if}
      </div>
    </div>
  </div>
{/if}

{#if borrar}
  <Confirmar titulo="¿Eliminar este registro?" accion="Eliminar" variante="peligro" ocupado={guardando} onaceptar={eliminar} oncerrar={() => (borrar = false)}>
    <p>Se elimina <strong class="text-tinta">{nombreRegistro || `el registro ${id}`}</strong> de {catalogo.toLowerCase()}. No se puede deshacer.</p>
  </Confirmar>
{/if}
