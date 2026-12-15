<script lang="ts">
  /** Las colas de Messenger: cuántos esperan en cada una y los que agotaron sus reintentos, para reintentarlos o descartarlos. */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { Cola, Fallido } from '#lib/dominio/programador/tareas.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import { descartarFallido, fetchColas, reintentarFallido, todosLosFallidos } from './api.ts'

  let { oncambio }: { oncambio?: () => void } = $props()

  const NOMBRE_COLA: Record<string, string> = { default: 'async (correos y push)', tareas: 'tareas', pesadas: 'pesadas', failed: 'fallidos' }

  let colas = $state.raw<Cola[]>([])
  let fallidos = $state.raw<Fallido[]>([])
  let cargando = $state(false)
  let ocupado = $state(false)
  let todos = $state<'reintentar' | 'descartar' | null>(null)

  async function cargar() {
    cargando = true
    try {
      ;({ colas, fallidos } = await fetchColas())
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cargando = false
    }
  }
  onMount(cargar)

  async function uno(f: Fallido, reintentar: boolean) {
    ocupado = true
    try {
      await (reintentar ? reintentarFallido(f.id) : descartarFallido(f.id))
      avisos.exito(reintentar ? `«${f.mensaje}» volvió a su cola.` : `«${f.mensaje}» descartado.`)
      await cargar()
      oncambio?.()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }

  async function aTodos() {
    const accion = todos
    if (!accion) return
    ocupado = true
    try {
      const { procesados } = await todosLosFallidos(accion)
      avisos.exito(`${procesados} ${procesados === 1 ? 'mensaje' : 'mensajes'} ${accion === 'reintentar' ? (procesados === 1 ? 'reintentado' : 'reintentados') : procesados === 1 ? 'descartado' : 'descartados'}.`)
      todos = null
      await cargar()
      oncambio?.()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }
</script>

<div class="@container flex flex-col gap-6">
  <dl class="grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-linea bg-linea @3xl:grid-cols-4">
    {#each colas as c (c.cola)}
      <div class="flex flex-col gap-0.5 bg-papel p-4">
        <dt class="text-sm text-tinta-2">{NOMBRE_COLA[c.cola] ?? c.cola}</dt>
        <dd class="text-2xl font-semibold tabular-nums {c.cola === 'failed' && c.esperando ? 'text-ambar' : ''}">{c.esperando}</dd>
        <dd class="text-xs text-tinta-3">esperando{c.enProceso ? `, ${c.enProceso} en proceso` : ''}{c.masVieja ? `, la más vieja del ${fechaCorta(c.masVieja)}` : ''}</dd>
      </div>
    {/each}
  </dl>

  <section class="flex flex-col gap-3" aria-labelledby="fallidos">
    <div class="flex flex-wrap items-start gap-3">
      <div class="min-w-0 flex-1">
        <h2 id="fallidos" class="font-semibold">Fallidos</h2>
        <p class="text-sm text-tinta-2">Correos, avisos push, reportes y despliegues de esquemas que agotaron sus reintentos. Las tareas del programador no llegan aquí: su fallo queda en su historial.</p>
      </div>
      <div class="flex gap-1">
        <Boton tam="sm" disabled={!fallidos.length || ocupado} onclick={() => (todos = 'reintentar')}>Reintentar todos</Boton>
        <Boton variante="quieto" tam="sm" class="text-rojo" disabled={!fallidos.length || ocupado} onclick={() => (todos = 'descartar')}>Descartar todos</Boton>
        <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" onclick={cargar} />
      </div>
    </div>
    {#if !fallidos.length}
      <p class="rounded-lg border border-dashed border-linea-2 p-6 text-center text-sm text-tinta-2">No hay mensajes fallidos.</p>
    {:else}
      <ul class="flex flex-col divide-y divide-linea border-y border-linea">
        {#each fallidos as f (f.id)}
          <li class="flex flex-col gap-2 py-3 @2xl:flex-row @2xl:items-center">
            <div class="min-w-0 flex-1">
              <span class="block text-sm font-medium">{f.mensaje}</span>
              <span class="block text-xs text-tinta-3">{f.clase}, cola {f.colaOriginal ?? 'sin cola'}, {f.reintentos} {f.reintentos === 1 ? 'reintento' : 'reintentos'}, {fechaCorta(f.fallo)}</span>
              {#if f.error}<span class="block text-xs break-words text-rojo">{f.claseError ? `${f.claseError.split('\\').pop()}: ` : ''}{f.error}</span>{/if}
            </div>
            <div class="flex gap-1">
              <Boton variante="quieto" tam="sm" disabled={ocupado} onclick={() => uno(f, true)}>Reintentar</Boton>
              <Boton variante="quieto" tam="sm" class="text-rojo" disabled={ocupado} onclick={() => uno(f, false)}>Descartar</Boton>
            </div>
          </li>
        {/each}
      </ul>
    {/if}
  </section>
</div>

{#if todos}
  <Confirmar titulo={todos === 'reintentar' ? '¿Reintentar todos?' : '¿Descartar todos?'} accion={todos === 'reintentar' ? 'Reintentar' : 'Descartar'} variante={todos === 'descartar' ? 'peligro' : 'principal'} ocupado={ocupado} onaceptar={aTodos} oncerrar={() => (todos = null)}>
    {todos === 'reintentar' ? `Los ${fallidos.length} mensajes vuelven a su cola.` : `Se borran los ${fallidos.length} mensajes sin enviarlos. No se puede deshacer.`}
  </Confirmar>
{/if}
