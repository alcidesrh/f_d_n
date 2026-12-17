<script lang="ts">
  /**
   * Publicación de la configuración del sistema: en qué modo está, lo que
   * falta publicar y las últimas revisiones. Publicar manda a cada navegador
   * lo vigente, con una nota, con aviso («Recargar») o pidiendo que vuelva a
   * cargar todo.
   */
  import { onMount } from 'svelte'
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { describirCambios, fechaRevision, NOTA_MAXIMA, notaLimpia, ORIGENES, puedePublicar, type ResumenPublicacion } from '#lib/dominio/metadata/publicacion.ts'
  import { fetchPublicacion, metadata, publicarMetadata } from '#lib/entidades/metadata.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { control } from '#lib/ui/estilos.ts'

  let resumen = $state.raw<ResumenPublicacion | null>(null)
  let cargando = $state(false)
  let publicando = $state(false)
  let error = $state('')
  let nota = $state('')
  let aviso = $state(false)
  let completa = $state(false)

  const manual = $derived(resumen?.modo === 'manual')
  const pendiente = $derived(resumen ? describirCambios(resumen.pendiente, 12) : [])
  const sePuede = $derived(!!resumen && !publicando && puedePublicar(resumen.pendiente, { aviso, completa }))

  const mensaje = (e: unknown) => (e instanceof HttpError && e.status === 403 ? 'Publicar la configuración pide el permiso de editar la configuración.' : textoDeError(e))

  async function cargar() {
    cargando = true
    try {
      resumen = await fetchPublicacion()
      error = ''
    } catch (e) {
      error = mensaje(e)
    } finally {
      cargando = false
    }
  }
  onMount(() => void cargar())

  // Otra revisión (un guardado, un despliegue, otra persona): lo pendiente cambió.
  $effect(() => {
    const r = metadata.revision
    if (r !== null && resumen && r !== resumen.revision && !cargando && !publicando) void cargar()
  })

  async function publicar(e: SubmitEvent) {
    e.preventDefault()
    if (!sePuede) return
    publicando = true
    try {
      resumen = await publicarMetadata({ nota: notaLimpia(nota), aviso, completa })
      avisos.exito(`Revisión ${resumen.revision} publicada`)
      nota = ''
      aviso = false
      completa = false
    } catch (err) {
      if (err instanceof HttpError && err.status === 409) avisos.aviso(err.message)
      else avisos.error(mensaje(err))
    } finally {
      publicando = false
    }
  }
</script>

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <header class="flex flex-wrap items-start justify-between gap-3">
    <div class="flex min-w-0 flex-col gap-1">
      {#if resumen}
        <p class="flex flex-wrap items-center gap-2">
          <Pastilla etiqueta={manual ? 'Modo manual' : 'Modo automático'} severidad={manual ? 'warn' : 'info'} />
          <span class="text-sm text-tinta-2">Revisión vigente <span class="font-semibold text-tinta tabular-nums">{resumen.revision}</span></span>
        </p>
        <p class="max-w-prose text-sm text-tinta-2">
          {#if manual}Lo que se guarda en la configuración de entidades espera aquí hasta que lo publique. El schema de la API se publica solo al desplegar. El modo se elige en el servidor.
          {:else}Cada navegador se pone al día solo al guardarse la configuración de una entidad, y el schema de la API al desplegar. Publicar aquí sirve para avisar con una nota o para que todos vuelvan a cargar todo.{/if}
        </p>
      {/if}
    </div>
    <button type="button" class="grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label="Actualizar" title="Actualizar" onclick={cargar}><Icono nombre="refresh" class={cargando ? 'animate-spin' : ''} /></button>
  </header>

  {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}

  {#if !resumen && cargando}
    <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else if resumen}
    <div class="grid grid-cols-1 items-start gap-6 @4xl:grid-cols-2 @4xl:gap-10">
      <form class="relative flex flex-col gap-4 overflow-hidden rounded-lg border border-linea bg-papel p-5 pl-6" onsubmit={publicar} aria-labelledby="pub-pendiente">
        <span class="absolute inset-y-0 left-0 w-1 {pendiente.length ? 'bg-ambar' : 'bg-jade'}" aria-hidden="true"></span>
        <h2 id="pub-pendiente" class="font-semibold">{pendiente.length ? 'Pendiente de publicar' : 'Todo publicado'}</h2>
        {#if pendiente.length}
          <ul class="flex flex-col gap-2 text-sm">
            {#each pendiente as l (l.texto)}<li class="flex items-start gap-2"><Icono nombre={l.icono} tam={18} class="mt-0.5 shrink-0 text-tinta-3" /><span class="min-w-0">{l.texto}</span></li>{/each}
          </ul>
        {:else}
          <p class="text-sm text-tinta-2">Cada navegador ya tiene lo vigente o lo toma al usarlo. Puede publicar igual para avisar o para que todos recarguen.</p>
        {/if}
        <div class="flex flex-col gap-1.5">
          <label for="pub-nota" class="text-sm font-medium text-tinta-2">Nota (opcional)</label>
          <textarea id="pub-nota" rows="2" maxlength={NOTA_MAXIMA} class="{control} h-auto py-2" bind:value={nota} placeholder="Qué cambió, para quien vea el aviso"></textarea>
          <p class="self-end text-xs text-tinta-3 tabular-nums">{nota.length} de {NOTA_MAXIMA}</p>
        </div>
        <label class="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" class="mt-0.5 size-4 accent-jade" bind:checked={aviso} />
          <span><span class="block font-medium">Avisar en cada navegador</span><span class="text-tinta-2">Muestra «Recargar» con la nota. Nunca recarga solo.</span></span>
        </label>
        <label class="flex cursor-pointer items-start gap-3 text-sm">
          <input type="checkbox" class="mt-0.5 size-4 accent-jade" bind:checked={completa} />
          <span><span class="block font-medium">Recargar todo</span><span class="text-tinta-2">Cada navegador vuelve a pedir el schema y la configuración, aunque no se vean cambios.</span></span>
        </label>
        <div class="flex justify-end"><Boton variante="principal" type="submit" icono="published-with-changes" ocupado={publicando} disabled={!sePuede}>Publicar</Boton></div>
      </form>

      <section class="flex min-w-0 flex-col gap-3" aria-labelledby="pub-historial">
        <h2 id="pub-historial" class="font-semibold">Últimas revisiones</h2>
        {#if !resumen.historial.length}
          <p class="text-sm text-tinta-2">Todavía no hay revisiones.</p>
        {:else}
          <ol class="flex flex-col">
            {#each resumen.historial as r (r.revision)}
              {@const o = ORIGENES[r.origen]}
              <li class="relative flex flex-col gap-1.5 border-l border-linea-2 pb-5 pl-5 last:pb-0">
                <span class="absolute top-1.5 -left-[5px] size-2.5 rounded-full {r.revision === resumen.revision ? 'bg-jade' : 'bg-linea-2'}" aria-hidden="true"></span>
                <div class="flex flex-wrap items-center gap-2">
                  <span class="font-semibold tabular-nums">{r.revision}</span>
                  <Pastilla etiqueta={o.etiqueta} severidad={o.severidad} />
                  {#if r.aviso}<Pastilla etiqueta="Con aviso" severidad="warn" />{/if}
                  {#if r.completa}<Pastilla etiqueta="Recargar todo" severidad="danger" />{/if}
                  <span class="ml-auto text-xs text-tinta-3">{fechaRevision(r.creadaEn)}</span>
                </div>
                {#each describirCambios(r.cambios) as l (l.texto)}
                  <p class="flex items-start gap-2 text-sm text-tinta-2"><Icono nombre={l.icono} tam={16} class="mt-0.5 shrink-0 text-tinta-3" /><span class="min-w-0 break-words">{l.texto}</span></p>
                {/each}
                {#if r.nota}<p class="rounded-md bg-realce px-3 py-2 text-sm whitespace-pre-line">{r.nota}</p>{/if}
                {#if r.usuario}<p class="text-xs text-tinta-3">Por {r.usuario}</p>{/if}
              </li>
            {/each}
          </ol>
        {/if}
      </section>
    </div>
  {/if}
</div>
