<script lang="ts">
  /**
   * Marco común de las integraciones (Forcon, Cybersource, MailPace): arriba,
   * la franja que dice si el sistema habla con el proveedor real o con el
   * simulado; el formulario a la izquierda, las pruebas y el estado por
   * empresa a la derecha, y la barra de guardar al pie. Avisa antes de salir
   * con cambios sin guardar.
   */
  import { beforeNavigate, goto } from '$app/navigation'
  import type { Snippet } from 'svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Confirmar from '#lib/ui/Confirmar.svelte'
  import { fechaHora } from './validar.ts'

  let {
    listo,
    error = '',
    activo,
    oncambiarActivo,
    real,
    simulado,
    nota,
    actualizadaEn = null,
    actualizadaPor = null,
    sucio,
    valido,
    guardando,
    onguardar,
    aviso,
    children,
    lado,
  }: {
    listo: boolean
    error?: string
    activo: boolean
    oncambiarActivo: (v: boolean) => void
    /** Qué pasa encendido, en una frase. */
    real: string
    /** Qué pasa apagado, en una frase. */
    simulado: string
    nota?: string
    actualizadaEn?: string | null
    actualizadaPor?: string | null
    sucio: boolean
    valido: boolean
    guardando: boolean
    onguardar: () => void
    aviso?: Snippet
    children: Snippet
    lado?: Snippet
  } = $props()

  let salida = $state<(() => void) | null>(null)
  let forzar = false
  beforeNavigate((nav) => {
    if (!sucio || forzar || guardando || nav.type === 'leave') return
    const destino = nav.to?.url
    if (!destino) return
    nav.cancel()
    salida = () => {
      forzar = true
      salida = null
      void goto(destino.pathname + destino.search + destino.hash)
    }
  })
  $effect(() => {
    if (!sucio) return
    const alSalir = (e: BeforeUnloadEvent) => e.preventDefault()
    addEventListener('beforeunload', alSalir)
    return () => removeEventListener('beforeunload', alSalir)
  })

  function enviar(e: SubmitEvent) {
    e.preventDefault()
    if (sucio && valido && !guardando) onguardar()
  }
</script>

<div class="@container mx-auto flex w-full max-w-6xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  {#if !listo && error}
    <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
  {:else if !listo}
    <div class="h-24 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
    <div class="h-72 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
  {:else}
    <label
        class="relative flex cursor-pointer items-center gap-4 overflow-hidden rounded-lg border p-4 pl-5 transition-colors {activo ? 'border-jade/40 bg-jade-suave' : 'border-linea bg-papel'}">
        <span class="absolute inset-y-0 left-0 w-1 {activo ? 'bg-jade' : 'bg-linea-2'}" aria-hidden="true"></span>
        <span class="min-w-0 flex-1">
          <span class="block font-semibold">{activo ? 'Conectado al proveedor real' : 'Trabajando con el simulado'}</span>
          <span class="block text-sm text-tinta-2">{activo ? real : simulado}</span>
        </span>
        <input type="checkbox" role="switch" class="peer sr-only" checked={activo} onchange={(e) => oncambiarActivo(e.currentTarget.checked)} />
        <span class="relative h-6 w-11 shrink-0 rounded-full bg-linea-2 transition-colors peer-checked:bg-jade peer-focus-visible:ring-3 peer-focus-visible:ring-jade/30 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-papel after:shadow after:transition-transform peer-checked:after:translate-x-5" aria-hidden="true"></span>
      </label>
      {@render aviso?.()}

      <div class="grid grid-cols-1 items-start gap-6 @4xl:grid-cols-[minmax(0,38rem)_minmax(0,1fr)] @4xl:gap-10">
        <form id="integracion" class="flex min-w-0 flex-col gap-6" onsubmit={enviar} novalidate>{@render children()}</form>
        {#if lado}<aside class="flex min-w-0 flex-col gap-6 @4xl:sticky @4xl:top-20">{@render lado()}</aside>{/if}
      </div>

    {#if nota}<p class="max-w-prose text-sm text-tinta-3">{nota}</p>{/if}

    <div class="sticky bottom-0 -mx-4 flex flex-wrap items-center justify-between gap-3 border-t border-linea bg-anden/95 px-4 py-3 backdrop-blur lg:-mx-8 lg:px-8">
      <p class="text-sm text-tinta-3" aria-live="polite">
        {#if error}<span class="text-rojo">{error}</span>
        {:else if sucio}<span class="text-ambar">Hay cambios sin guardar.</span>
        {:else if actualizadaEn}Último cambio el {fechaHora(actualizadaEn)}{actualizadaPor ? `, por ${actualizadaPor}` : ''}.
        {:else}Sin cambios.{/if}
      </p>
      <Boton variante="principal" type="submit" form="integracion" icono="save-outline" ocupado={guardando} disabled={!sucio || !valido}>Guardar</Boton>
    </div>
  {/if}
</div>

{#if salida}
  <Confirmar titulo="¿Salir sin guardar?" accion="Salir sin guardar" variante="peligro" onaceptar={() => salida?.()} oncerrar={() => (salida = null)}>
    Los cambios de esta página se pierden.
  </Confirmar>
{/if}
