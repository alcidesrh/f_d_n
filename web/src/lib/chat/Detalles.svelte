<script lang="ts">
  /**
   * Detalles de una conversación: de una persona, dónde trabaja y si está en
   * línea; de un grupo, sus miembros (quién escribe y por qué grupo está cada
   * uno), la foto y, para su dueño, editarlo. Desde aquí se fija arriba en la
   * bandeja y se sale del grupo.
   */
  import { textoDeError } from '#lib/api/http.ts'
  import type { Canal } from '#lib/dominio/chat/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import { prepararArchivo } from './archivo.ts'
  import Avatar from './Avatar.svelte'
  import { chat } from './estado.svelte.ts'

  let { canal, oneditar, onsalio, oncerrar }: { canal: Canal; oneditar: () => void; onsalio: () => void; oncerrar: () => void } = $props()

  const esGrupo = $derived(canal.tipo === 'grupo')
  const fijado = $derived(esGrupo ? canal.fijado : !!canal.contacto && chat.fijados.includes(canal.contacto.id))
  const miembros = $derived(
    [...canal.miembros].sort((a, b) => Number(b.id === canal.dueno) - Number(a.id === canal.dueno) || Number(chat.estaEnLinea(b.id)) - Number(chat.estaEnLinea(a.id)) || a.nombre.localeCompare(b.nombre)),
  )
  const viaNombre = (id: number | null) => (id === null ? null : (canal.subgrupos.find((s) => s.id === id)?.nombre ?? 'otro grupo'))

  let ocupado = $state(false)
  let saliendo = $state(false)
  let foto = $state<HTMLInputElement | null>(null)

  async function alternarFijado() {
    try {
      if (esGrupo) await chat.fijarGrupo(canal.id, !fijado)
      else if (canal.contacto) await chat.fijar(canal.contacto.id, !fijado)
    } catch (e) {
      avisos.error(textoDeError(e))
    }
  }

  async function cambiarFoto(archivo: File | undefined) {
    if (!archivo) return
    ocupado = true
    try {
      const { blob, nombre } = await prepararArchivo(archivo)
      await chat.fotoGrupo(canal.id, blob, nombre)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }

  async function quitarFoto() {
    ocupado = true
    try {
      await chat.fotoGrupo(canal.id, null)
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }

  async function salir() {
    ocupado = true
    try {
      const sigue = await chat.salirDeGrupo(canal.id)
      saliendo = false
      if (sigue) avisos.info('Saliste, pero sigues en el grupo por uno de los grupos que son miembros.')
      else onsalio()
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      ocupado = false
    }
  }
</script>

<Dialogo titulo={canal.tipo === 'sistema' ? 'Avisos del sistema' : esGrupo ? 'Detalles del grupo' : 'Detalles'} bind:abierto={() => true, (x) => !x && !ocupado && oncerrar()}>
  <div class="flex flex-col gap-5">
    <div class="flex items-center gap-4">
      <Avatar id={canal.id} nombre={canal.nombre} grupo={esGrupo} sistema={canal.tipo === 'sistema'} foto={canal.foto ?? canal.contacto?.foto} tam="lg" enLinea={canal.contacto ? chat.estaEnLinea(canal.contacto.id) : null} />
      <div class="min-w-0 flex-1">
        <p class="text-lg leading-tight font-semibold">{canal.nombre}</p>
        {#if canal.contacto}
          <p class="text-sm text-tinta-3">{canal.contacto.lugar ?? (canal.contacto.ambito === 'administracion' ? 'Administración' : '')}</p>
        {:else if esGrupo}
          <p class="text-sm text-tinta-3">{canal.modo === 'dirigido' ? 'Escriben el dueño y quienes marcó' : 'Todos escriben'}{canal.dePilotos ? '. Lo mantiene el sistema' : ''}</p>
        {:else}
          <p class="text-sm text-tinta-3">Salidas iniciadas, autorizaciones y otros avisos automáticos. Solo de lectura.</p>
        {/if}
      </div>
    </div>

    {#if canal.tipo !== 'sistema'}
      <div class="flex flex-wrap gap-2">
        <Boton variante="normal" tam="sm" icono={fijado ? 'keep-off-outline' : 'keep-outline'} onclick={alternarFijado}>{fijado ? 'Dejar de fijar' : 'Fijar arriba'}</Boton>
        {#if esGrupo && canal.administro}
          <Boton variante="normal" tam="sm" icono="edit-outline" onclick={oneditar}>Editar</Boton>
          <Boton variante="normal" tam="sm" icono="add-a-photo-outline" ocupado={ocupado} onclick={() => foto?.click()}>{canal.foto ? 'Cambiar la foto' : 'Poner foto'}</Boton>
          {#if canal.foto}<Boton variante="quieto" tam="sm" disabled={ocupado} onclick={quitarFoto}>Quitar la foto</Boton>{/if}
          <input bind:this={foto} type="file" accept="image/*" class="hidden" onchange={(e) => (void cambiarFoto(e.currentTarget.files?.[0]), (e.currentTarget.value = ''))} />
        {/if}
      </div>
    {/if}

    {#if esGrupo}
      <section class="flex flex-col gap-1">
        <h2 class="text-sm font-medium text-tinta-2">{canal.miembros.length} miembros</h2>
        <ul class="-mx-2 flex max-h-72 flex-col overflow-y-auto">
          {#each miembros as m (m.id)}
            <li class="flex items-center gap-3 rounded-md px-2 py-1.5">
              <Avatar id={m.id} nombre={m.nombre} foto={m.foto} enLinea={chat.estaEnLinea(m.id)} tam="sm" />
              <span class="min-w-0 flex-1">
                <span class="block truncate text-sm font-medium">{m.nombre}{m.id === chat.yo?.id ? ' (tú)' : ''}</span>
                <span class="block truncate text-xs text-tinta-3">{[m.lugar, viaNombre(m.via) ? `por ${viaNombre(m.via)}` : null].filter(Boolean).join(', ')}</span>
              </span>
              {#if m.id === canal.dueno}<span class="rounded-full bg-realce px-2 py-px text-xs text-tinta-2">Dueño</span>
              {:else if canal.modo === 'dirigido' && m.emisor}<Icono nombre="edit" tam={16} class="text-jade" />{/if}
            </li>
          {/each}
        </ul>
        {#if canal.subgrupos.length}
          <p class="pt-2 text-xs text-tinta-3">Grupos miembros: {canal.subgrupos.map((s) => s.nombre).join(', ')}</p>
        {/if}
      </section>
    {/if}
  </div>
  {#snippet pie()}
    {#if esGrupo && !canal.dePilotos}
      <Boton variante="quieto" icono="logout" class="mr-auto text-rojo hover:text-rojo" onclick={() => (saliendo = true)}>Salir del grupo</Boton>
    {/if}
    <Boton variante="quieto" onclick={oncerrar}>Cerrar</Boton>
  {/snippet}
</Dialogo>

{#if saliendo}
  <Confirmar titulo="Salir del grupo" accion="Salir" variante="peligro" ocupado={ocupado} onaceptar={salir} oncerrar={() => (saliendo = false)}>
    <p>Dejarás de recibir los mensajes de «{canal.nombre}». Para volver, alguien que lo administre tiene que agregarte.</p>
  </Confirmar>
{/if}
