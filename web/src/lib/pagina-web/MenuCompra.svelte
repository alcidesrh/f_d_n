<script lang="ts">
  /**
   * Las acciones de una compra en línea. Lo que no se puede hacer se ve
   * apagado y con el porqué (lo decide el backend por boleto; aquí se junta
   * por compra y se suma el permiso). Con ida y regreso, «Reasignar» va por
   * viaje, porque la taquilla reasigna una venta a la vez.
   */
  import { DropdownMenu } from 'bits-ui'
  import { disponibilidadCompra, viajesReasignables, type AccionCompra } from '#lib/dominio/pagina-web/acciones.ts'
  import type { CompraWeb } from '#lib/dominio/pagina-web/tipos.ts'
  import { permisosBoleto } from '#lib/boleto/permisos.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { compra, onelegir }: { compra: CompraWeb; onelegir: (a: AccionCompra, boletos?: number[]) => void } = $props()

  const ACCIONES: Array<{ accion: AccionCompra; etiqueta: string; icono: string; peligro?: boolean }> = [
    { accion: 'ver', etiqueta: 'Ver', icono: 'visibility-outline' },
    { accion: 'boleto', etiqueta: 'Boleto en PDF', icono: 'picture-as-pdf-outline' },
    { accion: 'editar', etiqueta: 'Editar el comprador', icono: 'edit-outline' },
    { accion: 'reasignar', etiqueta: 'Reasignar', icono: 'swap-horiz' },
    { accion: 'posponer', etiqueta: 'Posponer', icono: 'event-busy-outline' },
    { accion: 'factura', etiqueta: 'Crear factura', icono: 'receipt-long-outline' },
    { accion: 'reenviar', etiqueta: 'Reenviar el boleto', icono: 'forward-to-inbox-outline' },
    { accion: 'anular', etiqueta: 'Anular', icono: 'cancel-outline', peligro: true },
  ]

  type Item = { accion: AccionCompra; etiqueta: string; icono: string; peligro?: boolean; clave: string; motivo: string | null; boletos?: number[] }

  const items = $derived.by((): Item[] => {
    const motivos = disponibilidadCompra(compra, { anular: permisosBoleto.anular, reasignar: permisosBoleto.reasignar })
    return ACCIONES.flatMap((a): Item[] => {
      const viajes = a.accion === 'reasignar' && !motivos.reasignar ? viajesReasignables(compra) : []
      if (viajes.length > 1) return viajes.map((v) => ({ ...a, clave: `reasignar-${v.venta.id}`, etiqueta: `Reasignar ${v.etiqueta.toLowerCase()}`, motivo: null, boletos: v.boletos }))
      return [{ ...a, clave: a.accion, motivo: motivos[a.accion], boletos: a.accion === 'reasignar' ? (viajes[0]?.boletos ?? []) : undefined }]
    })
  })
</script>

<DropdownMenu.Root onOpenChange={(o) => o && void permisosBoleto.cargar()}>
  <DropdownMenu.Trigger aria-label="Acciones de la compra {compra.id}">
    {#snippet child({ props })}
      <button {...props} type="button" class="grid size-9 place-items-center rounded-md text-tinta-2 hover:bg-realce hover:text-tinta"><Icono nombre="more-vert" /></button>
    {/snippet}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content align="end" sideOffset={4} collisionPadding={12} class="z-50 max-h-[70dvh] w-72 overflow-y-auto rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
      {#each items as a (a.clave)}
        {#if a.peligro}<DropdownMenu.Separator class="my-1 h-px bg-linea" />{/if}
        <DropdownMenu.Item disabled={!!a.motivo} onSelect={() => onelegir(a.accion, a.boletos)}
          class="flex min-h-9 cursor-default items-start gap-3 rounded-md px-3 py-2 text-sm outline-none data-disabled:opacity-55 data-highlighted:bg-realce {a.peligro && !a.motivo ? 'text-rojo' : ''}">
          <Icono nombre={a.icono} tam={19} class="mt-px" />
          <span class="min-w-0">
            <span class="block">{a.etiqueta}</span>
            {#if a.motivo}<span class="block text-xs text-tinta-3">{a.motivo}</span>{/if}
          </span>
        </DropdownMenu.Item>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
