<script lang="ts">
  /**
   * El correo de la empresa. Por el ancho del propio contenedor: con mucho,
   * carpetas, lista y el correo (o el redactor); con menos, lista y correo;
   * en el teléfono, una cosa a la vez. El correo abierto va en la ruta
   * (`/correo/12`). Redactar ocupa el lugar del correo y su borrador se guarda
   * solo: cerrarlo no lo pierde (queda en Borradores).
   */
  import { untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { page } from '$app/state'
  import { textoDeError } from '#lib/api/http.ts'
  import { crearBorrador } from '#lib/correo/api.ts'
  import { correo } from '#lib/correo/estado.svelte.ts'
  import Lector from '#lib/correo/Lector.svelte'
  import Lista from '#lib/correo/Lista.svelte'
  import Redactor from '#lib/correo/Redactor.svelte'
  import { VISTAS } from '#lib/dominio/correo/modelo.ts'
  import type { Correo, ModoRespuesta, Vista } from '#lib/dominio/correo/tipos.ts'
  import { esAppAgencia, esAppPiloto } from '#lib/dominio/apps.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  const abierto = $derived(page.params.correo ? Number(page.params.correo) : null)
  /** El redactor abierto; `clave` cambia para montar uno nuevo aunque el anterior no tuviera borrador. */
  let redactor = $state<{ borrador: number | null; clave: number } | null>(null)
  let claves = 0

  const alto = esAppAgencia() || esAppPiloto()
    ? '-mx-4 -mt-4 -mb-[calc(5rem+env(safe-area-inset-bottom))] h-[calc(100dvh-7.5rem-env(safe-area-inset-top)-env(safe-area-inset-bottom))]'
    : 'h-[calc(100dvh-7.5rem-env(safe-area-inset-bottom))] lg:h-[calc(100dvh-3.5rem)]'
  const enPanel = $derived(redactor !== null || abierto !== null)

  $effect(() => {
    untrack(() => {
      if (!correo.listo) void correo.cargar()
      void correo.refrescarEstado(true)
    })
  })

  function contador(v: Vista): number {
    const c = correo.estado?.carpetas
    if (!c) return 0
    if (v === 'entrada') return c.entrada.noLeidos
    if (v === 'borradores') return c.borradores.total
    if (v === 'enviados') return c.enviados.fallidos
    return 0
  }

  const ir = (id: number | null) => goto(id === null ? '/correo' : `/correo/${id}`)

  function elegir(v: Vista) {
    correo.ver(v)
    if (!redactor) void ir(null)
  }

  function abrir(id: number) {
    const fila = correo.correos.find((c) => c.id === id)
    if (fila?.carpeta === 'borradores') return editar(id)
    redactor = null
    void ir(id)
  }

  const redactar = () => (redactor = { borrador: null, clave: ++claves })
  const editar = (id: number) => (redactor = { borrador: id, clave: ++claves })

  async function responder(origen: Correo, modo: ModoRespuesta) {
    try {
      const b = await crearBorrador({ origen: origen.id, modo })
      editar(b.id)
      void correo.refrescarEstado(true)
    } catch (e) {
      avisos.error(textoDeError(e) || 'No se pudo preparar la respuesta.')
    }
  }

  function cerrarRedactor(guardado: boolean) {
    redactor = null
    if (guardado) avisos.info('Borrador guardado.')
    if (correo.vista === 'borradores') void correo.cargar(true)
  }

  function alEnviar(enviado: Correo) {
    redactor = null
    avisos.exito(enviado.envio === 'pendiente' ? 'Enviado. Saliendo hacia los destinatarios de fuera…' : 'Enviado.')
    void correo.cargar(true)
  }
</script>

<div class="@container/correo flex min-h-0 {alto} lg:border-t-0">
  <nav class="hidden w-52 flex-none flex-col gap-0.5 border-r border-linea bg-anden px-2.5 py-3 @5xl/correo:flex" aria-label="Carpetas">
    <button type="button" class="mb-3 inline-flex h-11 items-center gap-2.5 rounded-lg bg-jade px-4 font-semibold text-sobre-jade hover:opacity-90" onclick={redactar}>
      <Icono nombre="edit-square-outline" tam={20} />Redactar
    </button>
    {#each VISTAS as v (v.vista)}
      {@const sel = correo.vista === v.vista}
      {@const n = contador(v.vista)}
      <button type="button" aria-current={sel ? 'true' : undefined} onclick={() => elegir(v.vista)}
        class="flex h-9 items-center gap-3 rounded-md px-3 text-sm {sel ? 'bg-papel font-semibold shadow-sm' : 'text-tinta-2 hover:bg-realce'}">
        <Icono nombre={sel ? v.icono.replace('-outline', '') : v.icono} tam={19} class={sel ? 'text-jade' : ''} />
        <span class="flex-1 text-left">{v.nombre}</span>
        {#if n}<span class="text-xs font-semibold tabular-nums {v.vista === 'enviados' ? 'text-rojo' : 'text-tinta-2'}" title={v.vista === 'enviados' ? `${n} sin entregar fuera` : undefined}>{n}</span>{/if}
      </button>
    {/each}
    {#if correo.estado}
      <p class="mt-auto flex items-center gap-1.5 truncate px-2 pt-3 text-xs text-tinta-3" title={correo.estado.direccion}><Icono nombre="alternate-email" tam={15} />{correo.estado.direccion}</p>
    {/if}
  </nav>

  <div class="min-h-0 w-full flex-none border-r border-linea @3xl/correo:w-[22rem] @6xl/correo:w-[26rem] {enPanel ? 'hidden @3xl/correo:block' : ''}">
    <Lista activo={abierto} onabrir={abrir} onredactar={redactar} onelegir={elegir} />
  </div>

  <div class="min-h-0 min-w-0 flex-1 {enPanel ? '' : 'hidden @3xl/correo:block'}">
    {#if redactor}
      {#key redactor.clave}
        <Redactor borrador={redactor.borrador} oncreado={(id) => redactor && (redactor.borrador = id)} oncerrar={cerrarRedactor} onenviado={alEnviar} />
      {/key}
    {:else if abierto !== null}
      {#key abierto}
        <Lector id={abierto} onvolver={() => ir(null)} onresponder={responder} oneditar={(id) => (void ir(null), editar(id))} onfuera={() => ir(null)} />
      {/key}
    {:else}
      <div class="grid h-full place-items-center bg-anden px-6 text-center">
        <div class="flex max-w-sm flex-col items-center gap-3">
          <Icono nombre="mail-outline" tam={40} class="text-tinta-3" />
          <p class="font-medium">Correo de la empresa</p>
          {#if correo.estado}
            <p class="text-sm text-tinta-2">Tu dirección es <strong class="font-semibold text-tinta">{correo.estado.direccion}</strong>. Lo que te escriban a ella, de la casa o de fuera, llega aquí.</p>
          {/if}
          <button type="button" class="mt-1 inline-flex h-9 items-center gap-2 rounded-md border border-linea-2 bg-papel px-3 text-sm hover:bg-realce" onclick={redactar}>
            <Icono nombre="edit-square-outline" tam={18} />Redactar
          </button>
        </div>
      </div>
    {/if}
  </div>
</div>
