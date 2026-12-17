<script lang="ts">
  /**
   * Configuración de la bitácora diaria: qué se registra (nivel y familias), a
   * quién se le sigue, cuánto se guarda y cada cuánto se resume.
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { buscarUsuarios, fetchConfiguracionBitacora, guardarConfiguracionBitacora } from '#lib/bitacora-diaria/api.ts'
  import { desdeDiaIso } from '#lib/dominio/bitacora-diaria/formato.ts'
  import type { CambiosBitacora, ConfiguracionBitacora, EntradaSeleccion, NivelActividad, Opcion, TipoActividad, TipoSeleccion, UsuarioBuscado } from '#lib/dominio/bitacora-diaria/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fechaHora } from '#lib/proveedores/validar.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control, seleccion as estiloSeleccion } from '#lib/ui/estilos.ts'

  type Formulario = Required<Omit<CambiosBitacora, 'seleccion'>> & { seleccion: EntradaSeleccion[] }

  const DESCRIPCION_NIVEL: Record<NivelActividad, string> = {
    minimo: 'Sesiones y peticiones que cambian algo (crear, guardar, anular…). Lo más liviano.',
    medio: 'Además, cada consulta y las consultas automáticas (contadas por minuto, no una por una).',
    maximo: 'Además, las pantallas que abre y cuánto tiempo, lo que imprime y los datos enviados (sin secretos).',
  }
  const ALCANCES = [
    { id: 'todos' as const, nombre: 'Todos los usuarios' },
    { id: 'seleccionados' as const, nombre: 'Solo seleccionados' },
  ]
  const TIPOS: Array<{ id: TipoSeleccion; nombre: string }> = [
    { id: 'usuario', nombre: 'Usuario' },
    { id: 'rol', nombre: 'Rol' },
    { id: 'empresa', nombre: 'Empresa' },
    { id: 'estacion', nombre: 'Estación' },
  ]
  const nombreTipo = (t: TipoSeleccion) => TIPOS.find((x) => x.id === t)?.nombre ?? t

  let config = $state.raw<ConfiguracionBitacora | null>(null)
  let f = $state<Formulario | null>(null)
  let error = $state('')
  let guardando = $state(false)

  // La entrada que se está por agregar a la selección.
  let tipo = $state<TipoSeleccion>('usuario')
  let elegido = $state<Opcion | null>(null)
  let desde = $state('')
  let hasta = $state('')
  let busqueda = $state('')
  let sugerencias = $state.raw<UsuarioBuscado[]>([])
  let campoExtra = $state('')

  const desdeConfig = (c: ConfiguracionBitacora): Formulario => ({
    activa: c.activa,
    nivel: c.nivel,
    familiasApagadas: [...c.familiasApagadas],
    alcance: c.alcance,
    seleccion: c.seleccion.map((e) => ({ ...e })),
    retencionMeses: c.retencionMeses,
    exportarAntesDeBorrar: c.exportarAntesDeBorrar,
    retencionResumenMeses: c.retencionResumenMeses,
    horaResumen: c.horaResumen,
    intervaloPantallaSegundos: c.intervaloPantallaSegundos,
    maxDetalleKb: c.maxDetalleKb,
    camposExtra: [...c.camposExtra],
    cambiosEntidades: c.cambiosEntidades,
  })
  /** Lo que se guardaría, comparable con lo guardado (sin los nombres de la selección). */
  const firma = (x: Formulario) => JSON.stringify({ ...x, seleccion: x.seleccion.map(({ tipo, id, desde, hasta }) => ({ tipo, id, desde, hasta })) })
  const sucio = $derived(!!config && !!f && firma(f) !== firma(desdeConfig(config)))
  const horaOk = $derived(!!f && /^([01]\d|2[0-3]):[0-5]\d$/.test(f.horaResumen))
  const enRango = (v: number, min: number, max: number) => Number.isFinite(v) && v >= min && v <= max
  const numerosOk = $derived(!!f && enRango(f.retencionMeses, 1, 60) && enRango(f.retencionResumenMeses, 0, 600) && enRango(f.intervaloPantallaSegundos, 10, 600) && enRango(f.maxDetalleKb, 1, 64))
  const sinNadie = $derived(!!f && f.activa && f.alcance === 'seleccionados' && !f.seleccion.length)
  const maximo = $derived(f?.nivel === 'maximo')

  const enNivel = (fam: TipoActividad) => config?.catalogo.niveles.find((n) => n.valor === f?.nivel)?.familias.includes(fam) ?? false
  const opcionesDe = (t: TipoSeleccion): Opcion[] => {
    const c = config?.catalogo
    return t === 'rol' ? (c?.roles ?? []) : t === 'empresa' ? (c?.empresas ?? []) : t === 'estacion' ? (c?.estaciones ?? []) : []
  }
  const formatoDia = (dia: string) => desdeDiaIso(dia)?.toLocaleDateString('es-GT') ?? dia
  function vigencia(e: EntradaSeleccion): string {
    if (e.desde && e.hasta) return `del ${formatoDia(e.desde)} al ${formatoDia(e.hasta)}`
    if (e.desde) return `desde el ${formatoDia(e.desde)}`
    return e.hasta ? `hasta el ${formatoDia(e.hasta)}` : ''
  }

  function aplicar(c: ConfiguracionBitacora) {
    config = c
    f = desdeConfig(c)
    error = ''
  }

  onMount(async () => {
    try {
      aplicar(await fetchConfiguracionBitacora())
    } catch (e) {
      error = textoDeError(e)
    }
  })

  let espera: ReturnType<typeof setTimeout> | undefined
  function alBuscar(q: string) {
    busqueda = q
    elegido = null
    clearTimeout(espera)
    if (q.trim().length < 2) {
      sugerencias = []
      return
    }
    espera = setTimeout(async () => {
      try {
        sugerencias = await buscarUsuarios(q.trim())
      } catch {
        sugerencias = []
      }
    }, 300)
  }

  function elegirTipo(t: TipoSeleccion) {
    tipo = t
    elegido = null
    busqueda = ''
    sugerencias = []
  }

  function agregar() {
    if (!f || !elegido) return
    f.seleccion.push({ tipo, id: elegido.id, desde: desde || null, hasta: hasta || null, nombre: elegido.nombre })
    elegido = null
    busqueda = ''
    sugerencias = []
    desde = ''
    hasta = ''
  }

  function alternarFamilia(fam: TipoActividad, encendida: boolean) {
    if (!f) return
    f.familiasApagadas = encendida ? f.familiasApagadas.filter((x) => x !== fam) : [...f.familiasApagadas, fam]
  }

  function agregarCampo(e: KeyboardEvent) {
    if (e.key !== 'Enter' && e.key !== ',') return
    e.preventDefault()
    const v = campoExtra.trim().replace(/,$/, '')
    if (f && v && !f.camposExtra.includes(v)) f.camposExtra.push(v)
    campoExtra = ''
  }

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (!f || !sucio || !horaOk || !numerosOk || guardando) return
    guardando = true
    error = ''
    const datos = $state.snapshot(f)
    try {
      aplicar(await guardarConfiguracionBitacora({ ...datos, seleccion: datos.seleccion.map(({ tipo, id, desde, hasta }) => ({ tipo, id, desde, hasta })) }))
      avisos.exito('Configuración de la bitácora guardada')
    } catch (err) {
      error = textoDeError(err)
    } finally {
      guardando = false
    }
  }

  let salida = $state<string | null>(null)
  let forzar = false
  beforeNavigate((nav) => {
    if (!sucio || forzar || nav.type === 'leave' || !nav.to) return
    nav.cancel()
    salida = nav.to.url.pathname + nav.to.url.search
  })
</script>

{#snippet fila(titulo: string, texto: string, activo: boolean, oncambio: (v: boolean) => void, deshabilitado = false)}
  <div class="flex items-start justify-between gap-4">
    <div>
      <p class="font-medium">{titulo}</p>
      <p class="text-sm text-tinta-2">{texto}</p>
    </div>
    <Interruptor {activo} {oncambio} {deshabilitado}><span class="sr-only">{titulo}</span></Interruptor>
  </div>
{/snippet}

{#snippet numero(id: string, etiqueta: string, ayuda: string, valor: number, min: number, max: number, poner: (v: number) => void, deshabilitado = false)}
  <div class="flex flex-col gap-1.5">
    <label for={id} class="text-sm font-medium text-tinta-2">{etiqueta}</label>
    <input {id} type="number" class="{control} w-32 tabular-nums" {min} {max} value={valor} disabled={deshabilitado} oninput={(e) => poner(e.currentTarget.valueAsNumber)} aria-invalid={!enRango(valor, min, max) || undefined} />
    <p class="text-sm {enRango(valor, min, max) ? 'text-tinta-3' : 'text-rojo'}">{ayuda}</p>
  </div>
{/snippet}

<div class="@container mx-auto flex w-full max-w-5xl flex-col gap-6 px-4 pt-5 pb-6 lg:px-8">
  {#if !config && error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !config || !f}
    <div class="h-96 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else}
    <form class="flex flex-col gap-6" onsubmit={guardar}>
      <section class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-5">
        {@render fila('Registrar la actividad de los usuarios', 'Apagada, solo queda la bitácora de negocio (ventas, boletos, salidas, accesos…), que sigue para todos.', f.activa, (v) => f && (f.activa = v))}
      </section>

      <div class="grid grid-cols-1 gap-6 @4xl:grid-cols-2">
        <section class="flex flex-col gap-5 {f.activa ? '' : 'opacity-55'}" aria-labelledby="bd-que">
          <h2 id="bd-que" class="font-semibold">Qué se registra</h2>
          <div class="flex flex-col gap-1.5">
            <Segmentado etiqueta="Nivel de detalle" opciones={config.catalogo.niveles.map((n) => ({ id: n.valor, nombre: n.etiqueta }))} valor={f.nivel} onelegir={(v) => f && f.activa && (f.nivel = v)} />
            <p class="text-sm text-tinta-3">{DESCRIPCION_NIVEL[f.nivel]}</p>
          </div>

          <fieldset class="flex flex-col gap-2" disabled={!f.activa}>
            <legend class="mb-1 text-sm font-medium text-tinta-2">Familias</legend>
            <div class="flex flex-wrap gap-x-5 gap-y-2">
              {#each config.catalogo.familias as fam (fam.valor)}
                {@const incluida = enNivel(fam.valor)}
                <label class="flex items-center gap-2 text-sm {incluida ? '' : 'text-tinta-3'}">
                  <input type="checkbox" class="size-4 accent-jade" checked={incluida && !f.familiasApagadas.includes(fam.valor)} disabled={!incluida} onchange={(e) => alternarFamilia(fam.valor, e.currentTarget.checked)} />
                  {fam.etiqueta}
                </label>
              {/each}
            </div>
            <p class="text-sm text-tinta-3">Una familia que el nivel no incluye no se registra. Se puede apagar una que sí incluye.</p>
          </fieldset>

          {@render fila('Cambios campo a campo de todo lo demás', 'Buses, rutas, tarifas, empresas…: qué campo cambió, de qué valor a cuál. Va a la bitácora de negocio.', f.cambiosEntidades, (v) => f && (f.cambiosEntidades = v))}

          <div class="flex flex-col gap-1.5 {maximo ? '' : 'opacity-55'}">
            <label for="bd-campos" class="text-sm font-medium text-tinta-2">Campos extra del cuerpo de las peticiones</label>
            <div class="flex min-h-10 flex-wrap items-center gap-1.5 rounded-md border border-linea-2 bg-papel px-2 py-1.5 focus-within:border-jade focus-within:ring-3 focus-within:ring-jade/20">
              {#each f.camposExtra as campo, i (campo)}
                <span class="inline-flex items-center gap-1 rounded bg-realce py-0.5 pr-1 pl-2 font-mono text-xs">
                  {campo}
                  <button type="button" class="rounded p-0.5 text-tinta-3 hover:text-rojo disabled:opacity-50" aria-label="Quitar {campo}" disabled={!maximo} onclick={() => f?.camposExtra.splice(i, 1)}><Icono nombre="close" tam={14} /></button>
                </span>
              {/each}
              <input id="bd-campos" class="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-tinta-3" placeholder={maximo ? 'Escribe el nombre y pulsa Enter' : 'Solo en nivel máximo'} disabled={!maximo} bind:value={campoExtra} onkeydown={agregarCampo} />
            </div>
            <p class="text-sm text-tinta-3">En nivel máximo se guardan los campos de la lista base ({config.catalogo.camposBase.length}) más estos. Contraseñas, tokens y tarjetas nunca se guardan.</p>
          </div>
        </section>

        <section class="flex flex-col gap-4 {f.activa ? '' : 'opacity-55'}" aria-labelledby="bd-quien">
          <h2 id="bd-quien" class="font-semibold">A quién se le sigue</h2>
          <Segmentado etiqueta="Alcance" opciones={ALCANCES} valor={f.alcance} onelegir={(v) => f && f.activa && (f.alcance = v)} />

          {#if f.alcance === 'todos'}
            <p class="text-sm text-tinta-2">Se registra la actividad de todos los usuarios.</p>
          {:else}
            <div class="flex flex-col gap-3 rounded-lg border border-linea p-4">
              <Segmentado etiqueta="Agregar por" opciones={TIPOS} valor={tipo} onelegir={elegirTipo} />
              {#if tipo === 'usuario'}
                <div class="relative">
                  <label for="bd-usuario" class="sr-only">Buscar usuario</label>
                  <input id="bd-usuario" class={control} placeholder="Buscar por nombre o usuario…" value={elegido ? elegido.nombre : busqueda} oninput={(e) => alBuscar(e.currentTarget.value)} autocomplete="off" />
                  {#if sugerencias.length && !elegido}
                    <ul class="absolute inset-x-0 top-11 z-10 max-h-64 overflow-auto rounded-md border border-linea bg-papel py-1 shadow-lg" role="listbox" aria-label="Usuarios encontrados">
                      {#each sugerencias as u (u.id)}
                        <li>
                          <button type="button" role="option" aria-selected="false" class="flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-sm hover:bg-realce" onclick={() => ((elegido = u), (sugerencias = []))}>
                            {u.nombre}<span class="text-xs text-tinta-3">@{u.username}</span>
                          </button>
                        </li>
                      {/each}
                    </ul>
                  {/if}
                </div>
              {:else}
                <label for="bd-opcion" class="sr-only">{nombreTipo(tipo)}</label>
                <select id="bd-opcion" class={estiloSeleccion} value={elegido?.id ?? ''} onchange={(e) => (elegido = opcionesDe(tipo).find((o) => o.id === Number(e.currentTarget.value)) ?? null)}>
                  <option value="" disabled>Elige {nombreTipo(tipo).toLowerCase()}…</option>
                  {#each opcionesDe(tipo) as o (o.id)}<option value={o.id}>{o.nombre}</option>{/each}
                </select>
              {/if}
              <div class="grid grid-cols-2 gap-3">
                <div class="flex flex-col gap-1">
                  <label for="bd-desde" class="text-xs text-tinta-2">Desde (opcional)</label>
                  <input id="bd-desde" type="date" class={control} bind:value={desde} max={hasta || undefined} />
                </div>
                <div class="flex flex-col gap-1">
                  <label for="bd-hasta" class="text-xs text-tinta-2">Hasta (opcional)</label>
                  <input id="bd-hasta" type="date" class={control} bind:value={hasta} min={desde || undefined} />
                </div>
              </div>
              <div class="flex justify-end">
                <Boton icono="add" onclick={agregar} disabled={!elegido}>Agregar</Boton>
              </div>
            </div>

            {#if f.seleccion.length}
              <ul class="flex flex-col divide-y divide-linea rounded-lg border border-linea">
                {#each f.seleccion as e, i (`${e.tipo}-${e.id}-${e.desde}-${e.hasta}`)}
                  <li class="flex items-center gap-3 px-3 py-2 text-sm">
                    <span class="w-16 shrink-0 text-xs text-tinta-3">{nombreTipo(e.tipo)}</span>
                    <span class="min-w-0 flex-1 truncate">{e.nombre ?? `${nombreTipo(e.tipo)} ${e.id}`}{#if e.desde || e.hasta}<span class="text-tinta-3">, {vigencia(e)}</span>{/if}</span>
                    <button type="button" class="rounded p-1 text-tinta-3 hover:bg-rojo-suave hover:text-rojo" aria-label="Quitar {e.nombre ?? e.id}" onclick={() => f?.seleccion.splice(i, 1)}><Icono nombre="close" tam={16} /></button>
                  </li>
                {/each}
              </ul>
            {:else}
              <p class="rounded-lg border border-dashed border-linea-2 p-4 text-center text-sm text-tinta-2">Todavía no hay nadie seleccionado: no se registrará la actividad de nadie.</p>
            {/if}
            <p class="text-sm text-tinta-3">Un rol o empresa incluye a todos sus usuarios; una estación, a quienes trabajan en ella. Las fechas incluyen el día.</p>
          {/if}
        </section>
      </div>

      <section class="flex flex-col gap-5 border-t border-linea pt-5" aria-labelledby="bd-tiempos">
        <h2 id="bd-tiempos" class="font-semibold">Retención y tiempos</h2>
        <div class="grid grid-cols-1 gap-5 @2xl:grid-cols-2 @4xl:grid-cols-3">
          {@render numero('bd-ret', 'Meses que se guarda el detalle', 'De 1 a 60. Pasado ese tiempo se borra el mes entero.', f.retencionMeses, 1, 60, (v) => f && (f.retencionMeses = v))}
          {@render numero('bd-res', 'Meses que se guarda el resumen diario', 'De 0 a 600; 0 es sin límite (una fila por usuario y día).', f.retencionResumenMeses, 0, 600, (v) => f && (f.retencionResumenMeses = v))}
          <div class="flex flex-col gap-1.5">
            <label for="bd-hora" class="text-sm font-medium text-tinta-2">Hora del resumen</label>
            <input id="bd-hora" type="time" class="{control} w-32 tabular-nums" bind:value={f.horaResumen} aria-invalid={!horaOk || undefined} />
            <p class="text-sm {horaOk ? 'text-tinta-3' : 'text-rojo'}">Desde esta hora se resume el día anterior.</p>
          </div>
          {@render numero('bd-int', 'Envío de pantallas (segundos)', 'De 10 a 600. Cada cuánto la aplicación manda las acciones de pantalla; solo en nivel máximo.', f.intervaloPantallaSegundos, 10, 600, (v) => f && (f.intervaloPantallaSegundos = v), !maximo)}
          {@render numero('bd-kb', 'Detalle máximo (KB)', 'De 1 a 64. Más grande, se guarda solo un resumen.', f.maxDetalleKb, 1, 64, (v) => f && (f.maxDetalleKb = v))}
        </div>
        <label class="flex items-center gap-2 text-sm">
          <input type="checkbox" class="size-4 accent-jade" bind:checked={f.exportarAntesDeBorrar} />
          Antes de borrar un mes, guardarlo en un archivo CSV comprimido en el servidor
        </label>
      </section>

      {#if sinNadie}
        <p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar" role="status">Con «Solo seleccionados» hay que elegir al menos un usuario, rol, empresa o estación.</p>
      {/if}

      <div class="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-linea bg-anden/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8">
        <p class="text-sm text-tinta-3" aria-live="polite">
          {#if error}<span class="text-rojo">{error}</span>
          {:else if sucio}<span class="text-ambar">Hay cambios sin guardar.</span>
          {:else if config.actualizadaEn}Último cambio el {fechaHora(config.actualizadaEn)}{config.actualizadaPor ? `, por ${config.actualizadaPor}` : ''}.{/if}
        </p>
        <div class="flex gap-2">
          {#if sucio}<Boton variante="quieto" onclick={() => config && aplicar(config)} disabled={guardando}>Descartar</Boton>{/if}
          <Boton variante="principal" type="submit" icono="save-outline" ocupado={guardando} disabled={!sucio || !horaOk || !numerosOk}>Guardar</Boton>
        </div>
      </div>
    </form>
  {/if}
</div>

{#if salida}
  <Confirmar titulo="¿Salir sin guardar?" accion="Salir sin guardar" variante="peligro" onaceptar={() => { forzar = true; const d = salida!; salida = null; void goto(d) }} oncerrar={() => (salida = null)}>
    Los cambios de esta página se pierden.
  </Confirmar>
{/if}
