<script lang="ts">
  /**
   * Ajustes de una tarea: si corre, cada cuánto, a qué hora (el ancla), cuánto
   * aguanta sin correr antes de darla por detenida y sus parámetros. Lo igual
   * al catálogo va como null; «Restablecer» vuelve todo al catálogo.
   */
  import { untrack } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { escribirIntervalo, intervaloLegible, leerIntervalo, UNIDADES, validarPlan, type Intervalo, type TareaProgramada, type Unidad } from '#lib/dominio/programador/tareas.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { ajustarTarea, restablecerTarea } from './api.ts'

  let { tarea, onlisto, oncerrar }: { tarea: TareaProgramada; onlisto: (t: TareaProgramada) => void; oncerrar: () => void } = $props()

  const t0 = untrack(() => tarea)
  let activa = $state(t0.plan.activa)
  let frecuencia = $state<Intervalo>(leerIntervalo(t0.plan.frecuencia) ?? { cantidad: 1, unidad: 'minute' })
  let tolerancia = $state<Intervalo>(leerIntervalo(t0.plan.tolerancia) ?? { cantidad: 15, unidad: 'minute' })
  let hora = $state(t0.plan.hora ?? '')
  let parametros = $state<Record<string, number | null>>(Object.fromEntries(t0.parametros.map((p) => [p.clave, t0.plan.parametros[p.clave] ?? p.defecto])))
  let guardando = $state(false)
  let restableciendo = $state(false)

  const invalido = $derived(validarPlan(frecuencia, tolerancia, hora || null))

  function cambio() {
    const f = escribirIntervalo(frecuencia)
    const tol = escribirIntervalo(tolerancia)
    return {
      activa,
      frecuencia: f === tarea.catalogo.frecuencia ? null : f,
      tolerancia: tol === tarea.catalogo.tolerancia ? null : tol,
      hora: !hora || hora === tarea.catalogo.hora ? null : hora,
      parametros: Object.fromEntries(tarea.parametros.map((p) => [p.clave, parametros[p.clave] === p.defecto ? null : (parametros[p.clave] ?? null)])),
    }
  }

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (invalido || guardando) return
    guardando = true
    try {
      const t = await ajustarTarea(tarea.codigo, cambio())
      avisos.exito(`«${t.nombre}»: ${t.plan.activa ? t.cuando : 'pausada'}. El programador toma el cambio en unos segundos.`)
      onlisto(t)
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      guardando = false
    }
  }

  async function restablecer() {
    restableciendo = true
    try {
      const t = await restablecerTarea(tarea.codigo)
      avisos.exito(`«${t.nombre}» vuelve al catálogo: ${t.cuando}.`)
      onlisto(t)
    } catch (err) {
      avisos.error(textoDeError(err))
    } finally {
      restableciendo = false
    }
  }

  const nombreUnidad = (u: (typeof UNIDADES)[number], n: number) => (n === 1 ? u.label : u.plural)
</script>

{#snippet lapso(id: string, etiqueta: string, valor: Intervalo, poner: (v: Intervalo) => void)}
  <div class="flex gap-2" role="group" aria-label={etiqueta}>
    <input {id} type="number" class="{control} w-24 tabular-nums" min="1" max="1440" value={valor.cantidad} oninput={(e) => poner({ ...valor, cantidad: e.currentTarget.valueAsNumber || 0 })} aria-label="Cantidad" />
    <select class="{seleccion} w-36" value={valor.unidad} onchange={(e) => poner({ ...valor, unidad: e.currentTarget.value as Unidad })} aria-label="Unidad">
      {#each UNIDADES as u (u.value)}<option value={u.value}>{nombreUnidad(u, valor.cantidad)}</option>{/each}
    </select>
  </div>
{/snippet}

<Dialogo titulo="Ajustes: {tarea.nombre}" ancho="md" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="tarea-ajustes" class="flex flex-col gap-5" onsubmit={guardar}>
    <div class="flex items-start justify-between gap-4">
      <div>
        <p class="font-medium">{activa ? 'Activa: corre según su horario' : 'Pausada: el horario no la corre'}</p>
        <p class="text-sm text-tinta-3">Pausada, «Ejecutar ahora» la sigue corriendo a mano.</p>
      </div>
      <Interruptor activo={activa} oncambio={(v) => (activa = v)}><span class="sr-only">Activa</span></Interruptor>
    </div>

    <div class="flex flex-col gap-1.5">
      <label for="ta-frecuencia" class="text-sm font-medium text-tinta-2">Frecuencia</label>
      {@render lapso('ta-frecuencia', 'Frecuencia', frecuencia, (v) => (frecuencia = v))}
      <p class="text-sm text-tinta-3">Catálogo: {tarea.catalogo.cuando}.</p>
    </div>

    <div class="flex flex-col gap-1.5">
      <label for="ta-hora" class="text-sm font-medium text-tinta-2">Hora (ancla)</label>
      <div class="flex items-center gap-2">
        <input id="ta-hora" type="time" class="{control} w-32 tabular-nums" bind:value={hora} />
        {#if hora}<Boton variante="quieto" tam="sm" onclick={() => (hora = '')}>Sin hora</Boton>{/if}
      </div>
      <p class="text-sm text-tinta-3">Una diaria corre a esta hora; una de intervalo cuenta desde ella («cada 6 horas desde las 00:30»). Vacía: {tarea.catalogo.hora ? `la del catálogo (${tarea.catalogo.hora})` : 'cuenta desde que arranca el programador'}.</p>
    </div>

    <div class="flex flex-col gap-1.5">
      <label for="ta-tolerancia" class="text-sm font-medium text-tinta-2">Tolerancia</label>
      {@render lapso('ta-tolerancia', 'Tolerancia', tolerancia, (v) => (tolerancia = v))}
      <p class="text-sm text-tinta-3">Sin una corrida buena en este lapso, el tablero avisa que está detenida. Catálogo: {intervaloLegible(tarea.catalogo.tolerancia)}.</p>
    </div>

    {#each tarea.parametros as p (p.clave)}
      <div class="flex flex-col gap-1.5">
        <label for="ta-{p.clave}" class="text-sm font-medium text-tinta-2">{p.etiqueta}</label>
        <div class="flex items-center gap-2">
          <input id="ta-{p.clave}" type="number" class="{control} w-28 tabular-nums" min={p.minimo} max={p.maximo} value={parametros[p.clave] ?? ''} oninput={(e) => (parametros[p.clave] = e.currentTarget.value === '' ? null : e.currentTarget.valueAsNumber)} />
          <span class="text-sm text-tinta-2">{p.unidad}</span>
        </div>
        <p class="text-sm text-tinta-3">{p.ayuda} De {p.minimo} a {p.maximo}; catálogo: {p.defecto}.</p>
      </div>
    {/each}

    {#if invalido}<p class="rounded-md bg-ambar-suave p-3 text-sm text-ambar" role="status">{invalido}</p>{/if}
    {#if tarea.ajuste?.cambiadoPor}<p class="text-xs text-tinta-3">Último cambio: {tarea.ajuste.cambiadoPor}, {fechaCorta(tarea.ajuste.cambiadoEn)}.</p>{/if}
  </form>
  {#snippet pie()}
    {#if tarea.ajuste}<Boton variante="quieto" class="mr-auto" ocupado={restableciendo} onclick={restablecer}>Restablecer al catálogo</Boton>{/if}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="tarea-ajustes" ocupado={guardando} disabled={!!invalido}>Guardar</Boton>
  {/snippet}
</Dialogo>
