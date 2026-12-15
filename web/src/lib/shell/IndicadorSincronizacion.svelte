<script lang="ts">
  /**
   * La sincronización con el sistema anterior en la cabecera: encendida se ve
   * siempre; apagada, solo quien puede encenderla. Un punto con el tono y, al
   * abrirlo, los avisos y el interruptor. Pregunta cada minuto con la pestaña
   * a la vista; sin el módulo o sin conexión, no se muestra.
   */
  import { Popover } from 'bits-ui'
  import { onMount } from 'svelte'
  import { textoDeError } from '#lib/api/http.ts'
  import { avisos as avisosDe, ETIQUETA, nivel, visible, type EstadoSincronizacion, type Nivel } from '#lib/dominio/sincronizacion/reglas.ts'
  import { fechaCorta } from '#lib/dominio/sistema/formato.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { cambiar, fetchEstado } from '#lib/sincronizacion/api.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const CADA_MS = 60_000
  const TONO: Record<Nivel, { punto: string; texto: string }> = {
    bien: { punto: 'bg-jade', texto: 'text-jade' },
    atencion: { punto: 'bg-ambar', texto: 'text-ambar' },
    error: { punto: 'bg-rojo', texto: 'text-rojo' },
    apagada: { punto: 'bg-tinta-3', texto: 'text-tinta-3' },
  }

  let estado = $state.raw<EstadoSincronizacion | null>(null)
  let ahora = $state(new Date())
  let cambiando = $state(false)
  let pidiendo = $state(false)

  const puedeCambiar = $derived(acceso.puede('config.editar'))
  const mostrar = $derived(visible(estado, puedeCambiar))
  const tono = $derived<Nivel>(estado ? nivel(estado, ahora) : 'apagada')
  const lineas = $derived(estado ? avisosDe(estado, ahora) : [])

  async function cargar() {
    try {
      estado = await fetchEstado()
      ahora = new Date()
    } catch {
      estado = null
    }
  }

  onMount(() => {
    let ultima = Date.now()
    void cargar()
    const refrescar = () => {
      if (document.visibilityState !== 'visible' || Date.now() - ultima < CADA_MS - 1000) return
      ultima = Date.now()
      void cargar()
    }
    const timer = setInterval(refrescar, CADA_MS)
    document.addEventListener('visibilitychange', refrescar)
    return () => {
      clearInterval(timer)
      document.removeEventListener('visibilitychange', refrescar)
    }
  })

  async function alternar() {
    const encender = !estado?.activo
    cambiando = true
    try {
      const r = await cambiar(encender)
      estado = r
      if (r.aviso) avisos.aviso(r.aviso)
      else avisos.exito(encender ? 'Sincronización encendida.' : 'Sincronización apagada.')
      pidiendo = false
    } catch (e) {
      avisos.error(textoDeError(e))
    } finally {
      cambiando = false
    }
  }
</script>

{#if mostrar && estado}
  <Popover.Root>
    <Popover.Trigger class="inline-flex h-9 items-center gap-2 rounded-md px-2 text-sm font-medium hover:bg-realce {TONO[tono].texto}" aria-label={ETIQUETA[tono]} title={ETIQUETA[tono]}>
      <span class="size-2 rounded-full {TONO[tono].punto} {tono === 'bien' ? 'motion-safe:animate-pulse' : ''}" aria-hidden="true"></span>
      <Icono nombre={estado.activo ? 'sync' : 'sync_disabled'} tam={18} />
      <span class="hidden md:inline">{estado.activo ? (estado.soloTraer ? 'Sinc., solo trae' : 'Sinc.') : 'Sinc. apagada'}</span>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content align="end" sideOffset={8} class="z-50 flex w-80 flex-col gap-3 rounded-lg border border-linea bg-papel p-4 shadow-xl">
        <p class="font-semibold">{ETIQUETA[tono]}</p>
        <p class="text-sm text-tinta-2">Lo que se vende, anula o registra aquí se escribe también en el sistema anterior, y lo de allá llega aquí en un minuto como mucho.</p>
        {#if lineas.length}
          <ul class="flex list-disc flex-col gap-1 pl-4 text-sm text-ambar">
            {#each lineas as l (l)}<li>{l}</li>{/each}
          </ul>
        {/if}
        <dl class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
          {#if estado.ultimoCicloEn}<dt class="text-tinta-3">Último ciclo</dt><dd>{fechaCorta(estado.ultimoCicloEn)}</dd>{/if}
          {#if estado.cambiadoEn}<dt class="text-tinta-3">{estado.activo ? 'Encendida' : 'Apagada'}</dt><dd>{fechaCorta(estado.cambiadoEn)}{estado.cambiadoPor ? `, por ${estado.cambiadoPor}` : ''}</dd>{/if}
        </dl>
        {#if puedeCambiar}
          <Boton tam="sm" variante={estado.activo ? 'peligro' : 'principal'} ocupado={cambiando} onclick={() => (pidiendo = true)}>{estado.activo ? 'Apagar la sincronización' : 'Encender la sincronización'}</Boton>
        {/if}
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>
{/if}

{#if pidiendo && estado}
  <Confirmar titulo={estado.activo ? '¿Apagar la sincronización?' : '¿Encender la sincronización?'} accion={estado.activo ? 'Apagar' : 'Encender'} variante={estado.activo ? 'peligro' : 'principal'} ocupado={cambiando} onaceptar={alternar} oncerrar={() => (pidiendo = false)}>
    {estado.activo ? 'Las ventas dejarán de comprobarse en el otro sistema: el mismo asiento podría venderse dos veces.' : 'Las ventas de aquí se escribirán también en el sistema anterior y las de allá llegarán aquí.'}
  </Confirmar>
{/if}
