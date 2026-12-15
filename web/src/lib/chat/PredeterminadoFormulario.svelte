<script lang="ts">
  /**
   * Crear o editar un mensaje predeterminado, en el orden del requisito:
   * nombre, a quién va y qué dice (el predeterminado con su configuración, y
   * el texto o los archivos propios). Sin predeterminado, el contenido propio
   * es todo el mensaje y sale a su hora. El backend vuelve a validar.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { borradorDe, DIAS, faltantes, type MensajePredeterminado, type OpcionesPredeterminados } from '#lib/dominio/chat/predeterminados.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import ElegirVarios from '#lib/ui/ElegirVarios.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { subirArchivo, urlArchivo } from './api.ts'
  import { crearPredeterminado, editarPredeterminado } from './predeterminados.ts'

  let { mensaje, opciones, onlisto, oncerrar }: { mensaje: MensajePredeterminado | null; opciones: OpcionesPredeterminados; onlisto: (m: MensajePredeterminado) => void; oncerrar: () => void } = $props()

  let b = $state(borradorDe(untrack(() => mensaje)))
  let intento = $state(false)
  let guardando = $state(false)
  let subiendo = $state(false)
  let error = $state('')
  let selector = $state<HTMLInputElement | null>(null)

  const tipo = $derived(opciones.tipos.find((t) => t.codigo === b.tipo))
  const pendientes = $derived(faltantes(b, tipo))
  const usuarios = $derived(opciones.usuarios.map((u) => ({ id: u.id, nombre: u.label, detalle: `@${u.usuario}` })))
  const nombreTipo = (codigo: string, nombre: string) => (codigo === 'libre' ? 'Ninguno: solo mi texto, imagen o archivo' : nombre)

  function alternarDia(d: number) {
    b.dias = b.dias.includes(d) ? b.dias.filter((x) => x !== d) : [...b.dias, d].sort((x, y) => x - y)
  }

  async function adjuntar(e: Event & { currentTarget: HTMLInputElement }) {
    const archivos = [...(e.currentTarget.files ?? [])].slice(0, 10 - b.archivos.length)
    e.currentTarget.value = ''
    subiendo = true
    try {
      for (const f of archivos) b.archivos.push(await subirArchivo(f, f.name))
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      subiendo = false
    }
  }

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    intento = true
    if (pendientes.length || guardando) return
    guardando = true
    error = ''
    try {
      const datos = $state.snapshot(b)
      const m = mensaje ? await editarPredeterminado(mensaje.id, datos) : await crearPredeterminado(datos)
      avisos.exito(mensaje ? 'Mensaje guardado.' : `«${m.nombre}» creado${m.activo ? ' y activo' : ''}.`)
      onlisto(m)
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo={mensaje ? 'Editar mensaje predeterminado' : 'Nuevo mensaje predeterminado'} ancho="lg" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="predeterminado" class="flex flex-col gap-6" onsubmit={guardar}>
    <section class="flex flex-col gap-3">
      <div class="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Campo etiqueta="Nombre" para="pd-nombre" class="min-w-0 flex-1">
          <!-- svelte-ignore a11y_autofocus -->
          <input id="pd-nombre" class={control} maxlength="120" placeholder="p. ej. Salidas Guatemala a Flores" bind:value={b.nombre} autofocus aria-invalid={(intento && !b.nombre.trim()) || undefined} />
        </Campo>
        <div class="pb-2">
          <Interruptor activo={b.activo} oncambio={(v) => (b.activo = v)}>{b.activo ? 'Activo' : 'Inactivo'}</Interruptor>
        </div>
      </div>
    </section>

    <section class="flex flex-col gap-3" aria-labelledby="pd-audiencia">
      <h3 id="pd-audiencia" class="font-semibold">A quién va</h3>
      <Campo etiqueta="Usuarios" para="pd-usuarios">
        <ElegirVarios id="pd-usuarios" opciones={usuarios} valor={b.usuarios} oncambio={(v) => (b.usuarios = v)} placeholder="Buscar por nombre o usuario" />
      </Campo>
      <Campo etiqueta="Grupos del chat" para="pd-grupos" ayuda="Llega a «Bitácora del sistema» de cada uno, una sola vez aunque esté en varios grupos.">
        <ElegirVarios id="pd-grupos" opciones={opciones.grupos} valor={b.grupos} oncambio={(v) => (b.grupos = v)} placeholder="Buscar grupo" vacio="No hay grupos en el chat" />
      </Campo>
    </section>

    <section class="flex flex-col gap-4" aria-labelledby="pd-contenido">
      <h3 id="pd-contenido" class="font-semibold">Qué dice y cuándo sale</h3>
      <Campo etiqueta="Predeterminado" para="pd-tipo" ayuda={tipo?.descripcion}>
        <select id="pd-tipo" class={seleccion} bind:value={b.tipo}>
          {#each opciones.tipos as t (t.codigo)}<option value={t.codigo}>{nombreTipo(t.codigo, t.nombre)}</option>{/each}
        </select>
      </Campo>

      {#if tipo && (tipo.exigeEmpresa || tipo.esAnomalia || tipo.exigeRuta)}
        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Campo etiqueta={tipo.exigeEmpresa ? 'Empresa' : 'Empresa (opcional)'} para="pd-empresa">
            <select id="pd-empresa" class={seleccion} value={b.empresa ?? ''} onchange={(e) => (b.empresa = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
              <option value="" disabled={tipo.exigeEmpresa}>{tipo.exigeEmpresa ? 'Elige la empresa' : 'Todas las empresas'}</option>
              {#each opciones.empresas as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
            </select>
          </Campo>
          {#if tipo.exigeRuta}
            <Campo etiqueta="Ruta" para="pd-ruta">
              <select id="pd-ruta" class={seleccion} value={b.ruta ?? ''} onchange={(e) => (b.ruta = e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
                <option value="" disabled>Elige la ruta</option>
                {#each opciones.rutas as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
              </select>
            </Campo>
          {/if}
        </div>
      {/if}

      {#if tipo?.conHora}
        <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
          <Campo etiqueta="Hora" para="pd-hora" ayuda={tipo.codigo === 'libre' ? undefined : `Vacía: ${opciones.horaCierre}`} class="sm:w-36">
            <input id="pd-hora" type="time" class="{control} tabular-nums" bind:value={b.hora} />
          </Campo>
          {#if tipo.conDias}
            <fieldset class="flex min-w-0 flex-col gap-1.5">
              <legend class="mb-1.5 text-sm font-medium text-tinta-2">Días (ninguno: todos)</legend>
              <div class="flex flex-wrap gap-1">
                {#each DIAS as d (d.valor)}
                  {@const activo = b.dias.includes(d.valor)}
                  <button type="button" class="h-9 w-11 rounded-md border text-sm transition-colors {activo ? 'border-jade bg-jade text-papel' : 'border-linea-2 bg-papel text-tinta-2 hover:bg-realce'}" aria-pressed={activo} aria-label={d.nombre} onclick={() => alternarDia(d.valor)}>{d.corto}</button>
                {/each}
              </div>
            </fieldset>
          {/if}
        </div>
      {/if}

      <Campo etiqueta={tipo?.exigeContenido ? 'Texto' : 'Texto (opcional, va antes del predeterminado)'} para="pd-texto">
        <textarea id="pd-texto" class="{control} h-auto min-h-20 resize-y py-2" rows="3" maxlength="2000" placeholder="Lo que quieres decir" bind:value={b.texto}></textarea>
        <p class="text-right text-xs text-tinta-3 tabular-nums">{b.texto.length} / 2000</p>
      </Campo>

      <div class="flex flex-col gap-2">
        {#if b.archivos.length}
          <ul class="flex flex-col gap-1.5">
            {#each b.archivos as a (a.id)}
              <li class="flex items-center gap-3 rounded-md border border-linea p-1.5">
                {#if a.imagen}
                  <img src={urlArchivo(a)} alt={a.nombre} class="size-10 rounded object-cover" />
                {:else}
                  <span class="grid size-10 place-items-center rounded bg-realce text-tinta-2"><Icono nombre="description-outline" /></span>
                {/if}
                <span class="min-w-0 flex-1 truncate text-sm">{a.nombre}</span>
                <button type="button" class="rounded p-1.5 text-tinta-3 hover:bg-rojo-suave hover:text-rojo" aria-label="Quitar {a.nombre}" onclick={() => (b.archivos = b.archivos.filter((x) => x.id !== a.id))}><Icono nombre="close" tam={16} /></button>
              </li>
            {/each}
          </ul>
        {/if}
        <div class="flex flex-wrap items-center gap-3">
          <Boton icono="attach-file" ocupado={subiendo} disabled={b.archivos.length >= 10} onclick={() => selector?.click()}>Adjuntar imagen o archivo</Boton>
          <span class="text-sm text-tinta-3">Hasta 10, de 10 MB cada uno.</span>
          <input bind:this={selector} type="file" multiple class="hidden" onchange={adjuntar} />
        </div>
      </div>
    </section>

    {#if intento && pendientes.length}
      <ul class="flex flex-col gap-0.5 rounded-md bg-ambar-suave p-3 text-sm text-ambar" role="status">
        {#each pendientes as p (p)}<li>{p}</li>{/each}
      </ul>
    {/if}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  </form>

  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="predeterminado" ocupado={guardando}>{mensaje ? 'Guardar' : 'Crear'}</Boton>
  {/snippet}
</Dialogo>
