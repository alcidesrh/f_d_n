<script lang="ts">
  /**
   * Crear o editar un enlace de una caja: texto e ícono, a dónde lleva, su
   * «Agregar nuevo» opcional (el botón +), otros nombres para buscarlo, si se
   * muestra y a qué roles.
   */
  import { untrack } from 'svelte'
  import { audienciaPayload } from '#lib/dominio/administracion/disposicion.ts'
  import type { Destino as TDestino, Enlace, EnlacePayload, Persona } from '#lib/dominio/administracion/tipos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import ElegirIcono from '#lib/ui/ElegirIcono.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Audiencia from './Audiencia.svelte'
  import Destino from './Destino.svelte'
  import { valido as destinoValido } from './destinos.ts'

  let { inicial, caja, guardando = false, onguardar, oncerrar }: { inicial: Enlace | null; caja: string; guardando?: boolean; onguardar: (p: EnlacePayload) => void; oncerrar: () => void } = $props()

  const e0 = untrack(() => inicial)
  let etiqueta = $state(e0?.etiqueta ?? '')
  let icono = $state<string | null>(e0?.icono ?? 'link')
  let claves = $state<string[]>([...(e0?.claves ?? [])])
  let clave = $state('')
  let abrir = $state.raw<TDestino | null>(e0 ? { ...e0.abrir } : { ruta: '', parametros: {}, path: null })
  let agregar = $state.raw<TDestino | null>(e0?.agregar ? { ...e0.agregar } : null)
  let activo = $state(e0?.activo ?? true)
  let audiencia = $state.raw<Persona[]>([...(e0?.audiencia ?? [])])

  const valido = $derived(etiqueta.trim() !== '' && !!icono && destinoValido(abrir) && (agregar === null || destinoValido(agregar)))

  function ponerClave() {
    const c = clave.trim()
    if (c && !claves.includes(c)) claves = [...claves, c]
    clave = ''
  }

  function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (!valido || !icono || !abrir) return
    onguardar({ etiqueta: etiqueta.trim(), icono, claves: claves.map((c) => c.trim()).filter(Boolean), abrir, agregar, activo, audiencia: audienciaPayload(audiencia) })
  }
</script>

<Dialogo titulo={e0 ? 'Editar enlace' : `Nuevo enlace en «${caja}»`} ancho="lg" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="enlace-dialogo" class="flex flex-col gap-5" onsubmit={guardar}>
    <Campo etiqueta="Texto" para="enl-texto">
      <div class="flex items-center gap-2">
        <span class="grid size-10 shrink-0 place-items-center rounded-md border border-linea bg-anden text-tinta-2" aria-hidden="true"><Icono nombre={icono || 'help-outline'} /></span>
        <input id="enl-texto" class={control} maxlength="80" bind:value={etiqueta} />
      </div>
    </Campo>
    <Campo etiqueta="Ícono" para="enl-icono">
      <ElegirIcono id="enl-icono" valor={icono} oncambio={(v) => (icono = v)} />
    </Campo>

    <fieldset class="flex flex-col gap-2 rounded-lg border border-linea p-4">
      <legend class="px-1 text-sm font-medium text-tinta-2">Al pulsarlo abre</legend>
      <Destino id="enl-abrir" titulo="Abrir" valor={abrir} oncambio={(d) => (abrir = d)} />
    </fieldset>
    <fieldset class="flex flex-col gap-2 rounded-lg border border-linea p-4">
      <legend class="px-1 text-sm font-medium text-tinta-2">Agregar nuevo (el botón +)</legend>
      <Destino id="enl-agregar" titulo="Agregar nuevo" opcional valor={agregar} oncambio={(d) => (agregar = d)} />
    </fieldset>

    <Campo etiqueta="Otros nombres para buscarlo" para="enl-claves" ayuda="Escribe uno y pulsa Enter, por ejemplo el nombre que tenía en el sistema anterior.">
      <div class="flex flex-wrap items-center gap-1.5 rounded-md border border-linea-2 bg-papel p-1.5 focus-within:border-jade">
        {#each claves as c (c)}
          <span class="inline-flex items-center gap-1 rounded bg-realce py-0.5 pr-1 pl-2 text-sm">
            {c}<button type="button" class="grid size-5 place-items-center rounded text-tinta-3 hover:text-rojo" aria-label="Quitar {c}" onclick={() => (claves = claves.filter((x) => x !== c))}><Icono nombre="close" tam={14} /></button>
          </span>
        {/each}
        <input
          id="enl-claves"
          class="min-w-32 flex-1 bg-transparent px-1.5 py-1 text-sm outline-none"
          bind:value={clave}
          onkeydown={(e) => {
            if (e.key === 'Enter' || e.key === ',') {
              e.preventDefault()
              ponerClave()
            } else if (e.key === 'Backspace' && !clave && claves.length) claves = claves.slice(0, -1)
          }}
          onblur={ponerClave} />
      </div>
    </Campo>

    <Interruptor activo={activo} oncambio={(v) => (activo = v)}>Se muestra (apagado, solo se ve al personalizar)</Interruptor>
    <Campo etiqueta="Mostrar a" para="enl-audiencia" ayuda="Además, solo lo ve quien ve su caja; su «Agregar nuevo», solo quien puede abrirlo.">
      <Audiencia id="enl-audiencia" sujeto="lo ven" valor={audiencia} oncambio={(v) => (audiencia = v)} />
    </Campo>
  </form>
  {#snippet pie()}
    {#if !valido && etiqueta.trim()}<span class="mr-auto text-sm text-tinta-3">Completa a dónde lleva (y su Agregar nuevo, si tiene).</span>{/if}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="enlace-dialogo" ocupado={guardando} disabled={!valido}>Guardar</Boton>
  {/snippet}
</Dialogo>
