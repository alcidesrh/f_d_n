<script lang="ts">
  /**
   * Reportar afectación: cuatro pasos, uno por pantalla y con opciones
   * grandes para el teléfono. Qué pasa (el bus, algo externo o los
   * pasajeros), el detalle, la urgencia y el resumen para enviar. Cae sobre
   * el bus que conduce y la atiende logística; cuando la resuelven, le llega
   * un aviso. «Urgente» (arriba, en cualquier pestaña) abre aquí con
   * `?urgente=1`: la urgencia ya puesta, el piloto solo dice qué pasa.
   */
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import { cuerpo, etiquetaTipo, etiquetaUrgencia, faltaEnPaso, MAX_DETALLE, PASOS, TIPOS, URGENCIAS, vacio, type BorradorReporte, type TipoReportePiloto } from '#lib/dominio/piloto/reporte.ts'
  import type { ParaReportarPiloto } from '#lib/dominio/piloto/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { fetchParaReportarPiloto, reportarAfectacionPiloto } from '#lib/piloto/api.ts'
  import { vibrar } from '#lib/pwa/telefono.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let datos = $state.raw<ParaReportarPiloto | null>(null)
  let error = $state('')
  const conUrgencia = (): BorradorReporte => ({ ...vacio(), urgencia: page.url.searchParams.has('urgente') ? 'urgente' : null })
  let b = $state(conUrgencia())
  let paso = $state(0)
  let intento = $state(false)
  let enviando = $state(false)
  let enviada = $state<number | null>(null)
  const falta = $derived(faltaEnPaso(paso, b))

  async function cargar() {
    error = ''
    try {
      datos = await fetchParaReportarPiloto()
    } catch (e) {
      error = textoDeError(e) || 'No se pudo preparar el reporte.'
    }
  }
  void cargar()

  function elegirTipo(t: TipoReportePiloto) {
    if (b.tipo !== t) b.partes = []
    b.tipo = t
  }

  function alternarParte(p: string) {
    b.partes = b.partes.includes(p) ? b.partes.filter((x) => x !== p) : [...b.partes, p]
  }

  function siguiente() {
    intento = true
    if (falta) return
    intento = false
    paso++
  }

  function atras() {
    intento = false
    paso--
  }

  async function enviar() {
    intento = true
    if (falta || enviando) return
    enviando = true
    try {
      enviada = (await reportarAfectacionPiloto(cuerpo(b))).id
      void vibrar('exito')
    } catch (e) {
      void vibrar('aviso')
      avisos.error(textoDeError(e) || 'No se pudo enviar la afectación.')
    } finally {
      enviando = false
    }
  }

  /** Tocaron «Urgente» estando ya en un reporte: se le pone la urgencia sin perder lo escrito. */
  $effect(() => {
    if (page.url.searchParams.has('urgente') && enviada === null) b.urgencia = 'urgente'
  })

  function reiniciar() {
    b = vacio()
    paso = 0
    intento = false
    enviada = null
    void cargar()
  }

  const opcion = (elegida: boolean) =>
    `flex w-full items-center gap-3 rounded-lg border p-4 text-left transition-colors pointer-coarse:min-h-16 ${elegida ? 'border-jade bg-jade-suave' : 'border-linea bg-papel hover:border-linea-2'}`
  const tonoUrgencia = { normal: 'text-tinta-2', grave: 'text-ambar', urgente: 'text-rojo' } as const
</script>

<div class="flex flex-col gap-4">
  {#if error}
    <div class="flex flex-col gap-3 rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">
      <p>{error}</p>
      <div><Boton tam="sm" onclick={cargar}>Reintentar</Boton></div>
    </div>
  {:else if !datos}
    <div class="h-40 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if !datos.bus}
    <div class="flex flex-col items-center gap-3 rounded-lg border border-linea bg-papel px-5 py-10 text-center">
      <Icono nombre="no-transfer-outline" tam={36} class="text-tinta-3" />
      <p class="font-medium">No tiene bus asignado</p>
      <p class="text-sm text-tinta-2">Si necesita reportar algo, escriba a logística por el chat.</p>
      <Boton href="/chat" icono="forum-outline">Abrir el chat</Boton>
    </div>
  {:else if enviada !== null}
    <div class="flex flex-col items-center gap-3 rounded-lg border border-linea bg-papel px-5 py-10 text-center" role="status">
      <span class="grid size-14 place-items-center rounded-full bg-jade-suave text-jade"><Icono nombre="check" tam={30} /></span>
      <p class="font-semibold">Afectación enviada a logística</p>
      <p class="letrero text-2xl font-bold tabular-nums">N.º {enviada}</p>
      <p class="text-sm text-tinta-2">Le llegará un aviso cuando la resuelvan.</p>
      <Boton onclick={reiniciar}>Reportar otra</Boton>
    </div>
  {:else}
    {#if b.urgencia === 'urgente'}
      <p class="flex items-center gap-2 rounded-lg bg-rojo px-4 py-3 font-semibold text-white"><Icono nombre="emergency" tam={22} />Reporte urgente: logística y administración reciben la alerta enseguida.</p>
    {/if}
    <ol class="grid grid-cols-4 gap-1.5" aria-label="Pasos">
      {#each PASOS as nombre, i (nombre)}
        <li class="flex flex-col gap-1.5" aria-current={i === paso ? 'step' : undefined}>
          <span class="h-1.5 rounded-full {i < paso ? 'bg-jade' : i === paso ? 'bg-asfalto' : 'bg-linea'}"></span>
          <span class="text-sm {i === paso ? 'font-semibold text-tinta' : 'text-tinta-3'}">{nombre}</span>
        </li>
      {/each}
    </ol>

    <div class="flex items-center gap-2 rounded-md bg-realce px-3 py-2 text-sm">
      <Icono nombre="directions-bus-outline" tam={18} class="text-tinta-2" />
      <span>Bus <span class="font-semibold">{datos.bus.codigo}</span>{datos.bus.matricula ? `, placa ${datos.bus.matricula}` : ''}</span>
    </div>

    {#if paso === 0}
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 text-lg font-semibold">¿Qué tipo de afectación es?</legend>
        {#each TIPOS as t (t.valor)}
          <button type="button" class={opcion(b.tipo === t.valor)} aria-pressed={b.tipo === t.valor} onclick={() => elegirTipo(t.valor)}>
            <Icono nombre={t.icono} tam={26} class={b.tipo === t.valor ? 'text-jade' : 'text-tinta-2'} />
            <span class="min-w-0 flex-1">
              <span class="block font-medium">{t.etiqueta}</span>
              <span class="block text-sm text-tinta-2">{t.explicacion}</span>
            </span>
          </button>
        {/each}
      </fieldset>
    {:else if paso === 1}
      <fieldset class="flex flex-col gap-3">
        {#if b.tipo === 'bus'}
          <legend class="mb-2 text-lg font-semibold">¿Qué partes del bus están afectadas?</legend>
          <div class="grid grid-cols-2 gap-2">
            {#each datos.partes as p (p)}
              {@const marcada = b.partes.includes(p)}
              <button type="button" class="flex min-h-14 items-center gap-2 rounded-lg border px-3 py-2 text-left {marcada ? 'border-jade bg-jade-suave font-medium' : 'border-linea bg-papel hover:border-linea-2'}" aria-pressed={marcada} onclick={() => alternarParte(p)}>
                <Icono nombre={marcada ? 'check-box' : 'check-box-outline-blank'} tam={20} class={marcada ? 'text-jade' : 'text-tinta-3'} />{p}
              </button>
            {/each}
          </div>
          <label for="detalle" class="mt-1 text-sm font-medium">Detalle{b.partes.includes('Otra') ? '' : ' (opcional)'}</label>
        {:else}
          <legend class="mb-2 text-lg font-semibold">Describa la afectación</legend>
        {/if}
        <textarea
          id="detalle"
          class="{control} h-auto min-h-32 py-2 leading-relaxed"
          rows="5"
          maxlength={MAX_DETALLE}
          placeholder={b.tipo === 'bus' ? 'Qué nota, desde cuándo…' : 'Qué pasa y dónde está…'}
          bind:value={b.descripcion}></textarea>
        <p class="text-right text-xs text-tinta-3 tabular-nums">{b.descripcion.length} de {MAX_DETALLE}</p>
      </fieldset>
    {:else if paso === 2}
      <fieldset class="flex flex-col gap-2">
        <legend class="mb-2 text-lg font-semibold">¿Qué tan urgente es?</legend>
        {#each URGENCIAS as u (u.valor)}
          <button type="button" class={opcion(b.urgencia === u.valor)} aria-pressed={b.urgencia === u.valor} onclick={() => (b.urgencia = u.valor)}>
            <Icono nombre={u.valor === 'normal' ? 'schedule' : u.valor === 'grave' ? 'warning-outline' : 'emergency-outline'} tam={26} class={tonoUrgencia[u.valor]} />
            <span class="min-w-0 flex-1">
              <span class="block font-medium">{u.etiqueta}</span>
              <span class="block text-sm text-tinta-2">{u.explicacion}</span>
            </span>
          </button>
        {/each}
      </fieldset>
    {:else}
      <section class="flex flex-col gap-3">
        <h2 class="text-lg font-semibold">Revise y envíe</h2>
        <dl class="divide-y divide-linea rounded-lg border border-linea bg-papel">
          <div class="flex gap-3 p-3"><dt class="w-24 flex-none text-sm text-tinta-3">Tipo</dt><dd class="text-sm">{etiquetaTipo(b.tipo)}</dd></div>
          {#if b.tipo === 'bus'}
            <div class="flex gap-3 p-3"><dt class="w-24 flex-none text-sm text-tinta-3">Partes</dt><dd class="text-sm">{b.partes.join(', ')}</dd></div>
          {/if}
          {#if b.descripcion.trim()}
            <div class="flex gap-3 p-3"><dt class="w-24 flex-none text-sm text-tinta-3">Detalle</dt><dd class="text-sm whitespace-pre-line">{b.descripcion.trim()}</dd></div>
          {/if}
          <div class="flex gap-3 p-3"><dt class="w-24 flex-none text-sm text-tinta-3">Urgencia</dt><dd class="text-sm font-medium {b.urgencia ? tonoUrgencia[b.urgencia] : ''}">{etiquetaUrgencia(b.urgencia)}</dd></div>
        </dl>
      </section>
    {/if}

    {#if intento && falta}<p class="text-sm text-rojo" role="alert">{falta}</p>{/if}

    <div class="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] flex gap-2 bg-anden py-2">
      {#if paso > 0}<Boton class="h-14! flex-1" tam="lg" disabled={enviando} onclick={atras}>Atrás</Boton>{/if}
      {#if paso < PASOS.length - 1}
        <Boton class="h-14! flex-1" tam="lg" variante="principal" onclick={siguiente}>Siguiente</Boton>
      {:else}
        <Boton class="h-14! flex-1" tam="lg" variante="principal" icono="send-outline" ocupado={enviando} onclick={enviar}>Enviar a logística</Boton>
      {/if}
    </div>
  {/if}
</div>
