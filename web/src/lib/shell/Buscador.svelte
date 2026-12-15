<script lang="ts">
  /**
   * Ir a cualquier pantalla escribiendo (Ctrl+K o /): lo de los menús del
   * usuario y las pantallas del catálogo que puede abrir.
   */
  import { goto } from '$app/navigation'
  import { Command, Dialog } from 'bits-ui'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { destinoDeItem, menus, type NavItem } from '#lib/estado/menus.svelte.ts'
  import { PANTALLAS, destino, enlace, resolver } from '#lib/pantallas.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let { abierto = $bindable(false) }: { abierto?: boolean } = $props()

  interface Opcion {
    href: string
    titulo: string
    icono: string
    grupo: string
  }

  const opciones = $derived.by(() => {
    const vistos = new Set<string>()
    const lista: Opcion[] = []
    const recorrer = (items: NavItem[], ruta: string[]) => {
      for (const i of items) {
        const href = destinoDeItem(i)
        if (href && !vistos.has(href)) {
          vistos.add(href)
          lista.push({ href, titulo: i.label, icono: i.icon ?? 'arrow-forward', grupo: ruta.join(' / ') || 'Menú' })
        }
        recorrer(i.children, href ? ruta : [...ruta, i.label])
      }
    }
    for (const area of Object.values(menus.areas)) for (const m of area) recorrer(m.items, [])
    for (const p of PANTALLAS) {
      if (p.publica) continue
      const href = enlace(p.name)
      const c = href ? resolver(href.split('?')[0]) : null
      if (!href || vistos.has(href) || !c || !acceso.puedeEntrar(destino(c))) continue
      vistos.add(href)
      lista.push({ href, titulo: p.titulo, icono: p.icono ?? 'arrow-forward', grupo: 'Otras pantallas' })
    }
    return lista
  })

  const grupos = $derived(Map.groupBy(opciones, (o) => o.grupo))

  function ir(href: string) {
    abierto = false
    void goto(href)
  }
</script>

<Dialog.Root bind:open={abierto}>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-40 bg-asfalto/45" />
    <Dialog.Content class="fixed top-[12vh] left-1/2 z-50 w-[min(36rem,calc(100vw-1.5rem))] -translate-x-1/2 overflow-hidden rounded-lg bg-papel shadow-2xl outline-none">
      <Dialog.Title class="sr-only">Ir a una pantalla</Dialog.Title>
      <Command.Root loop>
        <div class="flex items-center gap-2 border-b border-linea px-4">
          <Icono nombre="search" class="text-tinta-3" />
          <Command.Input class="h-13 flex-1 bg-transparent text-lg outline-none placeholder:text-tinta-3" placeholder="Ir a… venta, boletos, salidas" />
          <kbd class="rounded border border-linea px-1.5 text-xs text-tinta-3">Esc</kbd>
        </div>
        <Command.List class="max-h-[55vh] overflow-y-auto p-2">
          <Command.Viewport>
            <Command.Empty class="px-3 py-6 text-center text-tinta-2">Ninguna pantalla con ese nombre.</Command.Empty>
            {#each [...grupos] as [grupo, lista] (grupo)}
              <Command.Group>
                <Command.GroupHeading class="px-3 pt-3 pb-1 text-xs font-medium text-tinta-3">{grupo}</Command.GroupHeading>
                <Command.GroupItems>
                  {#each lista as o (o.href)}
                    <Command.Item value={`${o.titulo} ${o.grupo} ${o.href}`} onSelect={() => ir(o.href)} class="flex h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-tinta-2 data-selected:bg-jade-suave data-selected:text-tinta">
                      <Icono nombre={o.icono} tam={19} />
                      <span class="flex-1 truncate">{o.titulo}</span>
                    </Command.Item>
                  {/each}
                </Command.GroupItems>
              </Command.Group>
            {/each}
          </Command.Viewport>
        </Command.List>
      </Command.Root>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
