<script lang="ts">
  /**
   * Lo que espera a quien tiene sesión, en un solo lugar: autorizaciones por
   * resolver, pases aprobados sin usar, avisos del sistema sin leer y
   * afectaciones graves sin resolver. Sin nada pendiente la campana queda
   * quieta y el menú lo dice.
   */
  import { DropdownMenu } from 'bits-ui'
  import { goto } from '$app/navigation'
  import { alertasAfectacion } from '#lib/afectacion/alertas.svelte.ts'
  import { autorizaciones } from '#lib/autorizacion/estado.svelte.ts'
  import { chat } from '#lib/chat/estado.svelte.ts'
  import Insignia from '#lib/chat/Insignia.svelte'
  import Icono from '#lib/ui/Icono.svelte'

  const r = $derived(autorizaciones.resumen)
  const filas = $derived(
    [
      { n: r?.porResolver ?? 0, texto: (n: number) => (n === 1 ? '1 autorización por resolver' : `${n} autorizaciones por resolver`), icono: 'verified-user-outline', ir: '/autorizaciones?vista=por-resolver' },
      { n: r?.aprobadas ?? 0, texto: (n: number) => (n === 1 ? '1 pase aprobado sin usar' : `${n} pases aprobados sin usar`), icono: 'task-alt', ir: '/autorizaciones?vista=mias' },
      { n: chat.noLeidosAvisos, texto: (n: number) => (n === 1 ? '1 aviso sin leer' : `${n} avisos sin leer`), icono: 'campaign-outline', ir: chat.canalAvisos ? `/chat/${chat.canalAvisos}` : '/chat' },
      { n: alertasAfectacion.alertas.length, texto: (n: number) => (n === 1 ? '1 afectación grave sin resolver' : `${n} afectaciones graves sin resolver`), icono: 'report-outline', ir: '/afectaciones?vista=abiertas' },
    ].filter((f) => f.n > 0),
  )
  const total = $derived(filas.reduce((s, f) => s + f.n, 0))
  const item = 'flex min-h-10 cursor-pointer items-center gap-3 rounded-md px-3 py-2 text-sm text-tinta-2 outline-none data-highlighted:bg-realce data-highlighted:text-tinta'
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="relative grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce" aria-label={total ? `Pendientes: ${total}` : 'Nada pendiente'}>
    <Icono nombre={total ? 'notifications' : 'notifications-outline'} />
    <Insignia n={total} class="top-1 right-0.5" />
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content align="end" sideOffset={8} class="z-50 w-72 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
      {#each filas as f (f.ir)}
        <DropdownMenu.Item class={item} onSelect={() => void goto(f.ir)}>
          <Icono nombre={f.icono} tam={19} />{f.texto(f.n)}
        </DropdownMenu.Item>
      {:else}
        <p class="px-3 py-4 text-sm text-tinta-3">Nada le espera por ahora.</p>
      {/each}
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
