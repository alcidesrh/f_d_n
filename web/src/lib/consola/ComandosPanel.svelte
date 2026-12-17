<script lang="ts">
  /**
   * Los comandos de consola de un tema: cada uno con su descripción, su
   * riesgo, sus parámetros y «Ejecutar» (en segundo plano); los que no se
   * corren desde aquí dicen qué hacer en su lugar. Abajo, las últimas
   * operaciones del tema con su salida. Correr pide `sistema.comandos` (lo
   * decide el backend; `puedeEjecutar` solo apaga los botones). Uno delicado
   * se confirma escribiendo su nombre corto.
   */
  import { onDestroy, onMount } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import {
    agrupar,
    describirParametros,
    ESTADO,
    faltantes,
    lineaConValores,
    palabraDeConfirmacion,
    RIESGO,
    valoresIniciales,
    viva,
    type CatalogoTema,
    type Comando,
    type Operacion,
    type Tema,
    type Valores,
  } from '#lib/dominio/consola/comandos.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { fetchCatalogo, solicitarComando } from './api.ts'
  import OperacionDialogo from './OperacionDialogo.svelte'

  let { tema, oncatalogo, onterminada }: { tema: Tema; oncatalogo?: (c: CatalogoTema) => void; onterminada?: (o: Operacion) => void } = $props()

  let catalogo = $state.raw<CatalogoTema | null>(null)
  let error = $state('')
  let valores = $state<Record<string, Valores>>({})
  let pidiendo = $state<string | null>(null)
  let abierta = $state<number | null>(null)
  let porConfirmar = $state<{ comando: Comando; delicado: boolean } | null>(null)
  let palabra = $state('')

  const grupos = $derived(agrupar(catalogo?.comandos ?? []))
  const palabraOk = $derived(!!porConfirmar && palabra.trim() === palabraDeConfirmacion(porConfirmar.comando))
  const ocupado = (comando: string) => catalogo?.operaciones.find((o) => o.comando === comando && viva(o)) ?? null
  const ultima = (comando: string) => catalogo?.operaciones.find((o) => o.comando === comando) ?? null
  const valoresDe = (c: Comando) => valores[c.comando] ?? {}

  let temporizador: ReturnType<typeof setTimeout> | undefined
  let vivo = true

  export async function cargar(conAviso = false) {
    clearTimeout(temporizador)
    try {
      const anteriores = new Map((catalogo?.operaciones ?? []).map((o) => [o.id, o.estado]))
      const nuevo = await fetchCatalogo(tema, !conAviso)
      if (!vivo) return
      for (const c of nuevo.comandos) valores[c.comando] ??= valoresIniciales(c)
      for (const o of nuevo.operaciones) {
        const antes = anteriores.get(o.id)
        if (antes && antes !== o.estado && !viva(o)) avisarFin(o)
      }
      catalogo = nuevo
      oncatalogo?.(nuevo)
      error = ''
      // Mientras algo corre, se mira cada pocos segundos.
      if (nuevo.operaciones.some(viva)) temporizador = setTimeout(() => void cargar(), 3000)
    } catch (e) {
      error = e instanceof HttpError && e.status === 403 ? 'Ver los comandos pide el permiso config.editar.' : textoDeError(e)
    }
  }
  onMount(() => void cargar())
  onDestroy(() => {
    vivo = false
    clearTimeout(temporizador)
  })

  function avisarFin(o: Operacion) {
    if (o.estado === 'ok') avisos.exito(`«${o.titulo}» terminó bien.`)
    else if (o.estado === 'error') avisos.error(`«${o.titulo}» falló: mira su salida.`)
    onterminada?.(o)
  }

  function alCambiar(o: Operacion) {
    if (!viva(o)) avisarFin(o)
    void cargar()
  }

  function pedir(c: Comando) {
    if (c.riesgo === 'lectura') return void ejecutar(c)
    palabra = ''
    porConfirmar = { comando: c, delicado: c.riesgo === 'peligroso' }
  }

  function confirmar() {
    const p = porConfirmar
    if (!p || (p.delicado && !palabraOk)) return
    porConfirmar = null
    void ejecutar(p.comando)
  }

  async function ejecutar(c: Comando) {
    pidiendo = c.comando
    try {
      const { id } = await solicitarComando(c.comando, $state.snapshot(valoresDe(c)))
      avisos.info(`«${c.titulo}» quedó en cola (operación ${id}).`)
      abierta = id
      await cargar()
    } catch (e) {
      if (e instanceof HttpError && e.status === 409) {
        avisos.aviso(e.message)
        await cargar()
      } else avisos.error(e instanceof HttpError && e.status === 403 ? 'Correr comandos pide el permiso sistema.comandos.' : textoDeError(e))
    } finally {
      pidiendo = null
    }
  }

  const id = (c: Comando, p: string) => `${c.comando}-${p}`.replace(/[^\w-]/g, '_')
</script>

<div class="@container flex flex-col gap-6">
  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
  {#if catalogo && !catalogo.puedeEjecutar}
    <p class="rounded-md bg-realce p-3 text-sm text-tinta-2">Puedes ver los comandos, pero correrlos pide el permiso <code>sistema.comandos</code>.</p>
  {/if}

  {#if !catalogo && !error}
    <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if catalogo}
    {#each grupos as g (g.grupo)}
      <section class="flex flex-col" aria-label={g.grupo}>
        <h3 class="pb-2 text-sm font-medium text-tinta-2">{g.grupo}</h3>
        <ul class="flex flex-col divide-y divide-linea rounded-lg border border-linea bg-papel">
          {#each g.items as c (c.comando)}
            {@const enCurso = ocupado(c.comando)}
            {@const previa = ultima(c.comando)}
            {@const falta = faltantes(c, valoresDe(c))}
            <li class="relative flex flex-col gap-3 p-4 @4xl:flex-row @4xl:gap-6">
              {#if c.riesgo === 'peligroso'}<span class="absolute inset-y-0 left-0 w-1 bg-rojo" aria-hidden="true"></span>{/if}
              <div class="flex min-w-0 flex-1 flex-col gap-1.5 {c.ejecutable ? '' : 'opacity-80'}">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-medium">{c.titulo}</span>
                  <Pastilla etiqueta={RIESGO[c.riesgo].etiqueta} severidad={RIESGO[c.riesgo].severidad} />
                </div>
                <code class="text-xs break-all text-tinta-3">{lineaConValores(c, valoresDe(c))}</code>
                <p class="text-sm text-tinta-2">{c.descripcion}</p>
                {#if !c.ejecutable}
                  <p class="flex items-start gap-1.5 text-sm text-tinta-2">
                    <Icono nombre="info-outline" tam={16} class="mt-0.5 shrink-0 text-tinta-3" />
                    <span>{c.nota}{#if c.pantalla && enlace(c.pantalla)} <a class="text-jade underline-offset-2 hover:underline" href={enlace(c.pantalla)}>Abrir la pantalla</a>{/if}</span>
                  </p>
                {/if}
              </div>

              {#if c.ejecutable}
                <div class="flex flex-col gap-3 @4xl:w-80 @4xl:shrink-0">
                  {#each c.parametros as p (p.nombre)}
                    {#if p.tipo === 'bool'}
                      <label class="flex items-start gap-2 text-sm">
                        <input type="checkbox" class="mt-0.5 size-4 accent-jade" checked={valoresDe(c)[p.nombre] === true} onchange={(e) => (valores[c.comando]![p.nombre] = e.currentTarget.checked)} />
                        <span>{p.etiqueta}{#if p.ayuda}<span class="block text-xs text-tinta-3">{p.ayuda}</span>{/if}</span>
                      </label>
                    {:else}
                      <div class="flex flex-col gap-1">
                        <label for={id(c, p.nombre)} class="text-sm text-tinta-2">{p.etiqueta}{#if p.requerido}<span class="text-rojo"> (obligatorio)</span>{/if}</label>
                        {#if p.tipo === 'opcion'}
                          <select id={id(c, p.nombre)} class="{seleccion} h-9 text-sm" value={(valoresDe(c)[p.nombre] as string) ?? ''} onchange={(e) => (valores[c.comando]![p.nombre] = e.currentTarget.value || null)}>
                            <option value="" disabled={p.requerido}>Sin elegir</option>
                            {#each p.opciones as o (o)}<option value={o}>{o}</option>{/each}
                          </select>
                        {:else}
                          <input
                            id={id(c, p.nombre)}
                            class="{control} h-9 text-sm"
                            type={p.tipo === 'entero' ? 'number' : p.tipo === 'fecha' ? 'date' : 'text'}
                            min={p.tipo === 'entero' ? 0 : undefined}
                            value={valoresDe(c)[p.nombre] ?? ''}
                            oninput={(e) => {
                              const v = e.currentTarget.value
                              valores[c.comando]![p.nombre] = v === '' ? null : p.tipo === 'entero' ? Number(v) : v
                            }} />
                        {/if}
                        {#if p.ayuda}<p class="text-xs text-tinta-3">{p.ayuda}</p>{/if}
                      </div>
                    {/if}
                  {/each}
                  <div class="flex flex-wrap items-center gap-2">
                    <Boton
                      variante={c.riesgo === 'peligroso' ? 'peligro' : 'normal'}
                      tam="sm"
                      icono="play-arrow"
                      ocupado={pidiendo === c.comando}
                      disabled={!catalogo.puedeEjecutar || pidiendo !== null || enCurso !== null || falta.length > 0}
                      title={falta.length ? `Falta: ${falta.join(', ')}` : undefined}
                      onclick={() => pedir(c)}>Ejecutar</Boton>
                    {#if enCurso}
                      <Boton variante="quieto" tam="sm" onclick={() => (abierta = enCurso.id)}>Ver la operación en curso</Boton>
                    {:else if previa}
                      <Boton variante="quieto" tam="sm" onclick={() => (abierta = previa.id)}>Última: {ESTADO[previa.estado].etiqueta.toLowerCase()}</Boton>
                    {/if}
                  </div>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    <section class="flex flex-col gap-2" aria-labelledby="operaciones-{tema}">
      <div class="flex items-center gap-2">
        <h2 id="operaciones-{tema}" class="font-semibold">Últimas operaciones</h2>
        <Boton class="ml-auto" variante="quieto" tam="sm" icono="refresh" aria-label="Actualizar" onclick={() => cargar(true)} />
      </div>
      {#if !catalogo.operaciones.length}
        <p class="rounded-lg border border-dashed border-linea-2 p-6 text-center text-sm text-tinta-2">Todavía no se ha corrido ningún comando de este tema desde aquí.</p>
      {:else}
        <ul class="flex flex-col divide-y divide-linea border-y border-linea">
          {#each catalogo.operaciones as o (o.id)}
            <li class="flex items-center gap-3 py-2">
              <Pastilla etiqueta={ESTADO[o.estado].etiqueta} severidad={ESTADO[o.estado].severidad} class="w-28 shrink-0 justify-center" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{o.titulo}</span>
                <span class="block truncate text-xs text-tinta-3">{describirParametros(o.parametros) || 'sin parámetros'}, {o.solicitadoPor ?? 'sin usuario'}, {fechaCorta(o.solicitadoEn)}</span>
              </span>
              <Boton variante="quieto" tam="sm" onclick={() => (abierta = o.id)}>Ver salida</Boton>
            </li>
          {/each}
        </ul>
      {/if}
    </section>
  {/if}
</div>

{#if abierta !== null}
  {#key abierta}
    <OperacionDialogo id={abierta} puedeCancelar={catalogo?.puedeEjecutar} oncambio={alCambiar} oncerrar={() => (abierta = null)} />
  {/key}
{/if}

{#if porConfirmar && !porConfirmar.delicado}
  <Confirmar titulo={porConfirmar.comando.titulo} accion="Ejecutar" onaceptar={confirmar} oncerrar={() => (porConfirmar = null)}>
    <p>{porConfirmar.comando.descripcion}</p>
    <code class="text-xs break-all">{lineaConValores(porConfirmar.comando, valoresDe(porConfirmar.comando))}</code>
  </Confirmar>
{:else if porConfirmar}
  {@const c = porConfirmar.comando}
  <Dialogo titulo="Confirmar un comando delicado" ancho="sm" bind:abierto={() => true, (v) => !v && (porConfirmar = null)}>
    <form id="confirmar-delicado" class="flex flex-col gap-3 text-sm" onsubmit={(e) => (e.preventDefault(), confirmar())}>
      <p class="text-tinta-2">{c.descripcion}</p>
      <code class="text-xs break-all">{lineaConValores(c, valoresDe(c))}</code>
      <label for="confirmar-palabra">Escribe <strong class="font-mono">{palabraDeConfirmacion(c)}</strong> para correrlo:</label>
      <input id="confirmar-palabra" class={control} autocomplete="off" bind:value={palabra} />
    </form>
    {#snippet pie()}
      <Boton variante="quieto" onclick={() => (porConfirmar = null)}>Cancelar</Boton>
      <Boton variante="peligro" type="submit" form="confirmar-delicado" disabled={!palabraOk}>Ejecutar</Boton>
    {/snippet}
  </Dialogo>
{/if}
