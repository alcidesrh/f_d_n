<script lang="ts">
  /**
   * Los cambios de aquí que esperan ir al legado. El ciclo los reintenta hasta
   * `maxIntentos`; aquí se reintentan (vuelven a cero) o se descartan (se dan
   * por procesados sin llevarlos).
   */
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import type { CambioPendiente } from '#lib/dominio/sincronizacion/administracion.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { descartarPendientes, fetchPendientes, reintentarPendientes } from './api.ts'

  let { maxIntentos, oncambio }: { maxIntentos: number; oncambio?: () => void } = $props()

  let pendientes = $state.raw<CambioPendiente[]>([])
  let elegidos = $state<Set<number>>(new Set())
  let conError = $state(false)
  let cargando = $state(false)
  let ocupado = $state(false)
  let descartando = $state(false)

  const todosElegidos = $derived(pendientes.length > 0 && elegidos.size === pendientes.length)
  const plural = (n: number) => `${n} ${n === 1 ? 'cambio' : 'cambios'}`

  async function cargar() {
    cargando = true
    try {
      pendientes = (await fetchPendientes(conError)).pendientes
      elegidos = new Set()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cargando = false
    }
  }
  onMount(cargar)

  function alternar(id: number) {
    const s = new Set(elegidos)
    if (s.has(id)) s.delete(id)
    else s.add(id)
    elegidos = s
  }

  async function reintentar(ids: number[] | null) {
    ocupado = true
    try {
      const { reintentados } = await reintentarPendientes(ids)
      avisos.exito(`${plural(reintentados)} con los intentos en cero: el próximo ciclo ${reintentados === 1 ? 'lo lleva' : 'los lleva'}.`)
      await cargar()
      oncambio?.()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }

  async function descartar() {
    ocupado = true
    try {
      const { descartados } = await descartarPendientes([...elegidos])
      avisos.exito(`${plural(descartados)} ${descartados === 1 ? 'descartado' : 'descartados'}.`)
      descartando = false
      await cargar()
      oncambio?.()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }
</script>

<div class="@container flex flex-col gap-3">
  <div class="flex flex-wrap items-center gap-3">
    <Interruptor activo={conError} oncambio={(v) => { conError = v; void cargar() }}>Solo los que tienen error</Interruptor>
    <span class="text-sm text-tinta-2">{pendientes.length} a la vista{elegidos.size ? `, ${elegidos.size} elegidos` : ''}</span>
    <div class="ml-auto flex flex-wrap gap-1">
      <Boton tam="sm" disabled={!elegidos.size || ocupado} onclick={() => reintentar([...elegidos])}>Reintentar elegidos</Boton>
      <Boton variante="quieto" tam="sm" disabled={!pendientes.length || ocupado} onclick={() => reintentar(null)}>Reintentar todos</Boton>
      <Boton variante="quieto" tam="sm" class="text-rojo" disabled={!elegidos.size || ocupado} onclick={() => (descartando = true)}>Descartar elegidos</Boton>
      <Boton variante="quieto" tam="sm" icono="refresh" ocupado={cargando} aria-label="Actualizar" onclick={cargar} />
    </div>
  </div>

  {#if cargando && !pendientes.length}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !pendientes.length}
    <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">No hay cambios esperando ir al legado.</p>
  {:else}
    <div class="max-h-[60vh] overflow-auto rounded-lg border border-linea bg-papel">
      <table class="w-full text-sm">
        <thead class="sticky top-0 bg-papel text-left text-xs text-tinta-3">
          <tr class="border-b border-linea">
            <th class="w-10 p-2"><input type="checkbox" class="accent-jade" aria-label="Elegir todos" checked={todosElegidos} onchange={() => (elegidos = todosElegidos ? new Set() : new Set(pendientes.map((p) => p.id)))} /></th>
            <th class="p-2 font-medium">#</th>
            <th class="p-2 font-medium">Qué</th>
            <th class="p-2 font-medium">Desde</th>
            <th class="p-2 font-medium">Intentos</th>
            <th class="hidden p-2 font-medium @2xl:table-cell">Error</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-linea">
          {#each pendientes as p (p.id)}
            <tr class={elegidos.has(p.id) ? 'bg-jade-suave/40' : ''}>
              <td class="p-2 align-top"><input type="checkbox" class="accent-jade" aria-label="Elegir el cambio {p.id}" checked={elegidos.has(p.id)} onchange={() => alternar(p.id)} /></td>
              <td class="p-2 align-top tabular-nums text-tinta-3">{p.id}</td>
              <td class="p-2 align-top">{p.entidad} {p.registroId}{#if p.error}<span class="block text-xs break-words text-rojo @2xl:hidden">{p.error}</span>{/if}</td>
              <td class="p-2 align-top whitespace-nowrap">{fechaCorta(p.creadoEn)}</td>
              <td class="p-2 align-top whitespace-nowrap tabular-nums">{p.intentos} de {maxIntentos} {#if p.agotado}<Pastilla etiqueta="agotado" severidad="danger" />{/if}</td>
              <td class="hidden p-2 align-top text-xs break-words text-rojo @2xl:table-cell">{p.error ?? ''}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</div>

{#if descartando}
  <Confirmar titulo="¿Descartar {plural(elegidos.size)}?" accion="Descartar" variante="peligro" {ocupado} onaceptar={descartar} oncerrar={() => (descartando = false)}>
    Se dan por procesados sin llevarlos: el legado no los recibe. Úsalo solo con un registro que ya no existe o que se corrigió a mano.
  </Confirmar>
{/if}
