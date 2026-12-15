<script lang="ts">
  /** Crear o editar una caja: título, ícono, si se muestra y a qué roles. El color se conserva. */
  import { untrack } from 'svelte'
  import { audienciaPayload } from '#lib/dominio/administracion/disposicion.ts'
  import type { Persona, Seccion, SeccionPayload } from '#lib/dominio/administracion/tipos.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import ElegirIcono from '#lib/ui/ElegirIcono.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import Audiencia from './Audiencia.svelte'

  let { inicial, guardando = false, onguardar, oncerrar }: { inicial: Seccion | null; guardando?: boolean; onguardar: (p: SeccionPayload) => void; oncerrar: () => void } = $props()

  const s = untrack(() => inicial)
  let titulo = $state(s?.titulo ?? '')
  let icono = $state<string | null>(s?.icono ?? 'folder-outline')
  let activa = $state(s?.activa ?? true)
  let audiencia = $state.raw<Persona[]>([...(s?.audiencia ?? [])])

  const valido = $derived(titulo.trim() !== '' && !!icono)

  function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (!valido || !icono) return
    onguardar({ titulo: titulo.trim(), icono, color: s?.color ?? 'blue', activa, audiencia: audienciaPayload(audiencia) })
  }
</script>

<Dialogo titulo={s ? 'Editar caja' : 'Nueva caja'} ancho="lg" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="seccion-dialogo" class="flex flex-col gap-5" onsubmit={guardar}>
    <div class="flex items-center gap-3 rounded-lg border border-linea bg-anden p-3" aria-hidden="true">
      <span class="grid size-8 place-items-center rounded-md bg-asfalto text-papel"><Icono nombre={icono || 'help-outline'} tam={18} /></span>
      <span class="truncate font-semibold">{titulo || 'Título de la caja'}</span>
    </div>
    <Campo etiqueta="Título" para="sec-titulo">
      <input id="sec-titulo" class={control} maxlength="80" bind:value={titulo} />
    </Campo>
    <Campo etiqueta="Ícono" para="sec-icono">
      <ElegirIcono id="sec-icono" valor={icono} oncambio={(v) => (icono = v)} />
    </Campo>
    <Interruptor activo={activa} oncambio={(v) => (activa = v)}>Se muestra (apagada, solo se ve al personalizar)</Interruptor>
    <Campo etiqueta="Mostrar a" para="sec-audiencia">
      <Audiencia id="sec-audiencia" valor={audiencia} oncambio={(v) => (audiencia = v)} />
    </Campo>
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="seccion-dialogo" ocupado={guardando} disabled={!valido}>Guardar</Boton>
  {/snippet}
</Dialogo>
