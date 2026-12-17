<script lang="ts">
  import { DropdownMenu } from 'bits-ui'
  import { goto } from '$app/navigation'
  import { apariencia, type Modo } from '#lib/estado/apariencia.svelte.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import { sesion } from '#lib/estado/sesion.svelte.ts'
  import { appInstalable } from '#lib/pwa/app.svelte.ts'
  import Icono from '#lib/ui/Icono.svelte'

  /** La guía de la pantalla actual (o todas, desde la ayuda misma). */
  let { ayuda = '/ayuda' }: { ayuda?: string } = $props()

  const nombre = $derived(sesion.user ?? '')
  const iniciales = $derived(nombre.slice(0, 2).toUpperCase())
  const MODOS: Array<{ valor: Modo; texto: string; icono: string }> = [
    { valor: 'claro', texto: 'Claro', icono: 'light-mode-outline' },
    { valor: 'oscuro', texto: 'Oscuro', icono: 'dark-mode-outline' },
    { valor: 'sistema', texto: 'Como el equipo', icono: 'contrast' },
  ]
  const item = 'flex h-10 cursor-pointer items-center gap-3 rounded-md px-3 text-tinta-2 outline-none data-highlighted:bg-realce data-highlighted:text-tinta'
</script>

<DropdownMenu.Root>
  <DropdownMenu.Trigger class="grid size-9 place-items-center rounded-full bg-asfalto text-sm font-semibold text-sobre-asfalto ring-offset-2 ring-offset-anden hover:ring-2 hover:ring-linea-2" aria-label="Tu cuenta">
    {iniciales}
  </DropdownMenu.Trigger>
  <DropdownMenu.Portal>
    <DropdownMenu.Content align="end" sideOffset={8} class="z-50 w-64 rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
      <div class="px-3 pt-2 pb-3">
        <p class="font-medium">{nombre}</p>
        {#if acceso.estacionTrabajo}<p class="text-sm text-tinta-3">{acceso.estacionTrabajo.nombre}</p>{/if}
      </div>
      <DropdownMenu.Item class={item} onSelect={() => void goto(ayuda)}>
        <Icono nombre="help-outline" tam={19} />Ayuda de esta pantalla
      </DropdownMenu.Item>
      <DropdownMenu.Item class={item} onSelect={() => void goto('/mi-cuenta')}>
        <Icono nombre="account-circle-outline" tam={19} />Mi cuenta
      </DropdownMenu.Item>
      {#if acceso.estaciones.length > 1 && !acceso.datos?.agencia}
        <DropdownMenu.Item class={item} onSelect={() => (acceso.eligiendoEstacion = true)}>
          <Icono nombre="storefront-outline" tam={19} />Cambiar de estación
        </DropdownMenu.Item>
      {/if}
      {#if appInstalable.puedeInstalar}
        <DropdownMenu.Item class={item} onSelect={() => void appInstalable.instalar()}>
          <Icono nombre="install-mobile" tam={19} />Instalar la app
        </DropdownMenu.Item>
      {/if}
      <DropdownMenu.Separator class="my-1.5 h-px bg-linea" />
      <p class="px-3 pt-1 pb-1.5 text-xs text-tinta-3">Apariencia</p>
      <div class="grid grid-cols-3 gap-1 px-1.5 pb-1.5">
        {#each MODOS as m (m.valor)}
          <button
            class="flex flex-col items-center gap-1 rounded-md py-2 text-xs {apariencia.modo === m.valor ? 'bg-jade-suave text-tinta' : 'text-tinta-2 hover:bg-realce'}"
            aria-pressed={apariencia.modo === m.valor}
            onclick={() => apariencia.cambiar(m.valor)}>
            <Icono nombre={m.icono} tam={19} />{m.texto}
          </button>
        {/each}
      </div>
      <DropdownMenu.Separator class="my-1.5 h-px bg-linea" />
      <DropdownMenu.Item class={item} onSelect={() => sesion.logout()}>
        <Icono nombre="logout" tam={19} />Cerrar sesión
      </DropdownMenu.Item>
    </DropdownMenu.Content>
  </DropdownMenu.Portal>
</DropdownMenu.Root>
