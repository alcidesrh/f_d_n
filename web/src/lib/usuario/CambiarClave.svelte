<script lang="ts">
  /** Cambiar la contraseña de un usuario desde su listado. Al cambiarla se cierran sus sesiones abiertas. */
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { cambiarClave, nombreDeUsuario, numeroDeUsuario, type UsuarioFila } from './api.ts'

  let { usuario, oncerrar }: { usuario: UsuarioFila; oncerrar: () => void } = $props()

  let clave = $state('')
  let repetida = $state('')
  let guardando = $state(false)
  const distinta = $derived(!!repetida && clave !== repetida)
  const nombre = $derived(nombreDeUsuario(usuario))

  async function guardar(e: SubmitEvent) {
    e.preventDefault()
    if (!clave || clave !== repetida || guardando) return
    guardando = true
    try {
      const r = await cambiarClave(numeroDeUsuario(usuario), clave)
      avisos.exito(r.sesionesCerradas ? 'Contraseña cambiada. Se cerraron sus sesiones abiertas.' : 'Contraseña cambiada.')
      oncerrar()
    } catch (err) {
      avisos.error(textoDeError(err) || 'No se pudo cambiar la contraseña.')
    } finally {
      guardando = false
    }
  }
</script>

<Dialogo titulo="Cambiar contraseña" ancho="sm" bind:abierto={() => true, (v) => !v && oncerrar()}>
  <form id="cambiar-clave" class="flex flex-col gap-4" onsubmit={guardar}>
    <p class="text-sm text-tinta-2">De <strong class="text-tinta">{String(usuario.username ?? '')}</strong>{nombre ? `, ${nombre}` : ''}. Sus sesiones abiertas se cierran.</p>
    <Campo etiqueta="Nueva contraseña" para="cc-clave">
      <input id="cc-clave" type="password" class={control} bind:value={clave} autocomplete="new-password" required />
    </Campo>
    <Campo etiqueta="Repetir contraseña" para="cc-repetida" error={distinta ? 'Las contraseñas no coinciden.' : null}>
      <input id="cc-repetida" type="password" class={control} bind:value={repetida} autocomplete="new-password" aria-invalid={distinta || undefined} required />
    </Campo>
  </form>
  {#snippet pie()}
    <Boton variante="quieto" onclick={oncerrar}>Cancelar</Boton>
    <Boton variante="principal" type="submit" form="cambiar-clave" ocupado={guardando} disabled={!clave || clave !== repetida}>Cambiar contraseña</Boton>
  {/snippet}
</Dialogo>
