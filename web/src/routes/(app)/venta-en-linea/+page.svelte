<script lang="ts">
  /**
   * La página web pública vista desde adentro: lo que se vendió en línea, la
   * configuración de esa venta y los mensajes del formulario de contacto.
   * La sección elegida queda en `?pestana=`.
   */
  import { untrack } from 'svelte'
  import { goto } from '$app/navigation'
  import { urlActual } from '#lib/estado/url.svelte.ts'
  import Compras from '#lib/pagina-web/Compras.svelte'
  import Configuracion from '#lib/pagina-web/Configuracion.svelte'
  import Mensajes from '#lib/pagina-web/Mensajes.svelte'
  import { fetchMensajes } from '#lib/pagina-web/api.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'

  const PESTANAS = ['compras', 'configuracion', 'mensajes'] as const
  type Pestana = (typeof PESTANAS)[number]
  const pedida = untrack(() => urlActual().searchParams.get('pestana') as Pestana | null)
  let pestana = $state<Pestana>(pedida && PESTANAS.includes(pedida) ? pedida : 'compras')
  let sinLeer = $state(0)

  $effect(() => {
    fetchMensajes().then((r) => (sinLeer = r.sinLeer)).catch(() => {})
  })

  function elegir(p: Pestana) {
    pestana = p
    const q = new URLSearchParams(urlActual().search)
    if (p === 'compras') q.delete('pestana')
    else q.set('pestana', p)
    void goto('?' + q, { replace: true, shallow: true })
  }

  const opciones = $derived([
    { id: 'compras' as const, nombre: 'Compras' },
    { id: 'configuracion' as const, nombre: 'Configuración' },
    { id: 'mensajes' as const, nombre: sinLeer ? `Mensajes (${sinLeer})` : 'Mensajes' },
  ])
</script>

<div class="@container mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 pt-5 pb-6 lg:px-8">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <Segmentado etiqueta="Sección" {opciones} valor={pestana} onelegir={elegir} />
    {#if acceso.puede('pago.ver')}
      <a href="/pagos/transacciones" class="inline-flex items-center gap-1.5 text-sm text-tinta-2 hover:text-tinta"><Icono nombre="credit-card-outline" tam={18} />Transacciones con tarjeta</a>
    {/if}
  </div>

  {#if pestana === 'compras'}
    <Compras />
  {:else if pestana === 'configuracion'}
    <Configuracion />
  {:else}
    <Mensajes onsinleer={(n) => (sinLeer = n)} />
  {/if}
</div>
