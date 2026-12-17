<script lang="ts">
  /**
   * Reportar una afectación: qué pasó (los tipos que puedo reportar, lo más
   * urgente primero), dónde (la estación, el bus o la empresa, según el tipo;
   * propone mi estación de trabajo) y el detalle. Creada, el centinela avisa
   * enseguida a quien la atiende.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import { busesPara, empresasPara, estacionesPara, faltaParaReportar, PRIORIDADES, propuesta, reporteDe } from '#lib/dominio/afectacion/reglas.ts'
  import type { Afectacion, ParaReportar } from '#lib/dominio/afectacion/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control, seleccion } from '#lib/ui/estilos.ts'
  import { fetchParaReportar, reportar } from './api.ts'

  let { onreportada, oncerrar }: { onreportada: (a: Afectacion) => void; oncerrar: () => void } = $props()

  let datos = $state.raw<ParaReportar | null>(null)
  let error = $state('')
  let enviando = $state(false)
  let intento = $state(false)
  let tipoId = $state<number | null>(null)
  let r = $state<{ descripcion: string; empresa: number | null; estacion: number | null; bus: number | null }>({ descripcion: '', empresa: null, estacion: null, bus: null })

  const tipo = $derived(datos?.tipos.find((t) => t.id === tipoId) ?? null)
  const empresas = $derived(datos ? empresasPara(tipo, datos) : [])
  const estaciones = $derived(datos ? (tipo?.sujeto === 'bus' ? datos.estaciones : estacionesPara(tipo, datos)) : [])
  const buses = $derived(datos ? busesPara(tipo, datos) : [])
  const falta = $derived(datos ? faltaParaReportar(tipo, r, datos) : 'Cargando…')

  async function cargar() {
    error = ''
    try {
      datos = await fetchParaReportar()
    } catch (e) {
      error = textoDeError(e) || 'No se pudo preparar el reporte.'
    }
  }
  void cargar()

  /** Al cambiar de tipo se proponen de nuevo el lugar y la empresa; el detalle se conserva. */
  function elegirTipo(id: number | null) {
    tipoId = id
    const t = datos?.tipos.find((x) => x.id === id) ?? null
    if (!datos) return
    const p = propuesta(t, datos)
    r = { ...r, empresa: p.empresa, estacion: t?.sujeto === 'bus' ? (datos.estacion?.id ?? null) : p.estacion, bus: null }
  }

  const numero = (v: string) => (v ? Number(v) : null)

  async function enviar(e: SubmitEvent) {
    e.preventDefault()
    intento = true
    if (!tipo || falta || enviando) return
    enviando = true
    try {
      const a = await reportar(reporteDe(tipo, r))
      avisos.exito(`Afectación N.º ${a.id} reportada: ya se avisa a quien la atiende`)
      onreportada(a)
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo reportar la afectación.')
    } finally {
      enviando = false
    }
  }
</script>

<Dialogo titulo="Reportar una afectación" ancho="md" bind:abierto={() => true, (x) => !x && !enviando && oncerrar()}>
  {#if error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !datos}
    <div class="h-48 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !datos.tipos.length}
    <p class="rounded-md bg-realce p-3 text-sm">Su usuario no puede reportar afectaciones. Pida a quien administra los accesos la capacidad «Reportar afectaciones de la estación» o «Reportar averías y desgaste de los buses».</p>
  {:else}
    <form id="reportar-afectacion" class="flex flex-col gap-4" onsubmit={enviar}>
      <Campo etiqueta="¿Qué pasó?" para="afectacion-tipo" ayuda={tipo?.descripcion ?? undefined}>
        <select id="afectacion-tipo" class={seleccion} value={tipoId ?? ''} onchange={(e) => elegirTipo(numero(e.currentTarget.value))}>
          <option value="" disabled>Elija el tipo</option>
          {#each datos.tipos as t (t.id)}<option value={t.id}>{t.nombre} ({PRIORIDADES[t.prioridad].etiqueta.toLowerCase()})</option>{/each}
        </select>
      </Campo>
      {#if tipo?.sujeto === 'bus'}
        <Campo etiqueta="Bus" para="afectacion-bus">
          <select id="afectacion-bus" class={seleccion} value={r.bus ?? ''} onchange={(e) => (r.bus = numero(e.currentTarget.value))}>
            <option value="" disabled>Elija el bus</option>
            {#each buses as b (b.id)}<option value={b.id}>{b.codigo}{b.matricula ? `, placa ${b.matricula}` : ''}</option>{/each}
          </select>
        </Campo>
      {/if}
      {#if tipo && tipo.sujeto !== 'empresa'}
        <Campo etiqueta={tipo.sujeto === 'bus' ? 'Estación donde está (opcional)' : 'Estación'} para="afectacion-estacion">
          <select id="afectacion-estacion" class={seleccion} value={r.estacion ?? ''} onchange={(e) => (r.estacion = numero(e.currentTarget.value))}>
            <option value="" disabled={tipo.sujeto !== 'bus'}>{tipo.sujeto === 'bus' ? 'Sin estación' : 'Elija la estación'}</option>
            {#each estaciones as s (s.id)}<option value={s.id}>{s.nombre}</option>{/each}
          </select>
        </Campo>
      {/if}
      {#if tipo && tipo.sujeto !== 'bus' && empresas.length > 1}
        <Campo etiqueta="Empresa" para="afectacion-empresa">
          <select id="afectacion-empresa" class={seleccion} value={r.empresa ?? ''} onchange={(e) => (r.empresa = numero(e.currentTarget.value))}>
            <option value="" disabled>Elija la empresa</option>
            {#each empresas as em (em.id)}<option value={em.id}>{em.nombre}</option>{/each}
          </select>
        </Campo>
      {/if}
      <Campo etiqueta="Detalle" para="afectacion-detalle">
        <textarea id="afectacion-detalle" class="{control} h-auto min-h-24 py-2" rows="3" maxlength="2000" placeholder="Qué equipo, desde cuándo, qué se intentó" bind:value={r.descripcion}></textarea>
      </Campo>
      {#if tipo}<p class="text-xs text-tinta-3">Prioridad {PRIORIDADES[tipo.prioridad].etiqueta.toLowerCase()}: se avisa enseguida a quien la atiende y, si no se resuelve, se insiste y se escala.</p>{/if}
      {#if intento && falta}<p class="text-sm text-rojo" role="alert">{falta}</p>{/if}
    </form>
  {/if}
  {#snippet pie()}
    <Boton variante="quieto" disabled={enviando} onclick={oncerrar}>Cancelar</Boton>
    {#if datos?.tipos.length}<Boton type="submit" form="reportar-afectacion" variante="principal" ocupado={enviando}>Reportar</Boton>{/if}
  {/snippet}
</Dialogo>
