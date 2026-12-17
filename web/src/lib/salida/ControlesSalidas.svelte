<script lang="ts">
  /**
   * Los controles que comparten la lista y el calendario: el día (con
   * anterior, siguiente y hoy), cuántos días se ven, los estados con su
   * cuenta, las empresas, una hora exacta y la ruta fijada en la leyenda.
   * Cambian el estado compartido; cada vista vuelve a pedir lo suyo.
   */
  import { DropdownMenu } from 'bits-ui'
  import { desplazar, type Dias } from '#lib/dominio/salida/calendario.ts'
  import { ESTADOS, marcarEstado } from '#lib/dominio/salida/filtro.ts'
  import type { EstadoSalida } from '#lib/dominio/salida/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { salidas } from './estado.svelte.ts'

  let { calendario, porEstado, rutaNombre }: { calendario: boolean; porEstado: Partial<Record<EstadoSalida, number>> | null; rutaNombre: string | null } = $props()

  const DIAS: { id: Dias; nombre: string }[] = $derived([
    { id: 1, nombre: '1 día' },
    { id: 7, nombre: '7' },
    { id: 15, nombre: '15' },
    { id: 30, nombre: '30' },
    ...(calendario ? [{ id: 'ajustar' as const, nombre: 'Los que quepan' }] : []),
  ])
  const empresas = $derived(salidas.opciones?.empresas ?? [])
  const nombreEmpresas = $derived(
    !salidas.empresas.length ? 'Todas las empresas' : salidas.empresas.length === 1 ? (empresas.find((e) => e.id === salidas.empresas[0])?.nombre ?? '1 empresa') : `${salidas.empresas.length} empresas`,
  )
  const navegar = 'grid size-10 place-items-center rounded-md text-tinta-2 hover:bg-realce disabled:pointer-events-none disabled:opacity-40'
  const chip = (activa: boolean) => `inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-sm transition-colors ${activa ? 'border-tinta bg-tinta text-papel' : 'border-linea-2 text-tinta-2 hover:bg-realce'}`

  function alternarEmpresa(id: number) {
    salidas.empresas = salidas.empresas.includes(id) ? salidas.empresas.filter((e) => e !== id) : [...salidas.empresas, id]
  }
</script>

<section class="flex flex-col gap-3 rounded-lg border border-linea bg-papel p-3 @3xl:p-4" aria-label="Filtros">
  <div class="flex flex-wrap items-center gap-x-4 gap-y-3">
    <div class="flex items-center gap-1" role="group" aria-label="Día">
      <button type="button" class={navegar} aria-label="Día anterior" title="Día anterior" disabled={!calendario && salidas.sinFecha} onclick={() => (salidas.fecha = desplazar(salidas.fecha, -1))}><Icono nombre="chevron-left" /></button>
      <input type="date" class="{control} w-44" aria-label="Día" value={!calendario && salidas.sinFecha ? '' : salidas.fecha} onchange={(e) => {
        const v = e.currentTarget.value
        if (v) ((salidas.fecha = v), (salidas.sinFecha = false))
        else if (!calendario) salidas.sinFecha = true
        else e.currentTarget.value = salidas.fecha
      }} />
      <button type="button" class={navegar} aria-label="Día siguiente" title="Día siguiente" disabled={!calendario && salidas.sinFecha} onclick={() => (salidas.fecha = desplazar(salidas.fecha, 1))}><Icono nombre="chevron-right" /></button>
      <button type="button" class="h-10 rounded-md px-3 text-sm font-medium text-tinta-2 hover:bg-realce" onclick={() => (salidas.hoy(), (salidas.sinFecha = false))}>Hoy</button>
    </div>

    {#if calendario || !salidas.sinFecha}
      <Segmentado etiqueta="Días a la vista" opciones={DIAS} valor={salidas.dias} onelegir={(d) => (salidas.dias = d)} />
    {/if}
    {#if !calendario}
      <button type="button" class={chip(salidas.sinFecha)} aria-pressed={salidas.sinFecha} onclick={() => (salidas.sinFecha = !salidas.sinFecha)}>Cualquier día</button>
    {/if}

    {#if calendario || !salidas.sinFecha}<label class="flex items-center gap-2 text-sm whitespace-nowrap text-tinta-2">
      A las
      <input type="time" step="300" class="{control} w-32" value={salidas.hora ?? ''} aria-label="Solo a esta hora" onchange={(e) => (salidas.hora = e.currentTarget.value || null)} />
      {#if salidas.hora}<button type="button" class="grid size-8 place-items-center rounded-md hover:bg-realce" aria-label="A cualquier hora" title="A cualquier hora" onclick={() => (salidas.hora = null)}><Icono nombre="close" tam={18} /></button>{/if}
    </label>{/if}

    {#if empresas.length > 1}
      <DropdownMenu.Root>
        <DropdownMenu.Trigger class="inline-flex h-10 items-center gap-2 rounded-md border border-linea-2 px-3 text-sm hover:bg-realce">
          <Icono nombre="domain" tam={18} class="text-tinta-2" />{nombreEmpresas}<Icono nombre="expand-more" tam={18} class="text-tinta-3" />
        </DropdownMenu.Trigger>
        <DropdownMenu.Portal>
          <DropdownMenu.Content align="start" sideOffset={6} class="z-50 max-h-[60dvh] w-64 overflow-y-auto rounded-lg border border-linea bg-papel p-1.5 shadow-xl">
            {#each empresas as e (e.id)}
              <DropdownMenu.CheckboxItem checked={salidas.empresas.includes(e.id)} closeOnSelect={false} onCheckedChange={() => alternarEmpresa(e.id)} class="flex h-9 cursor-default items-center gap-2.5 rounded-md px-3 text-sm outline-none data-highlighted:bg-realce">
                {#snippet children({ checked })}
                  <span class="grid size-4 place-items-center rounded border {checked ? 'border-jade bg-jade text-sobre-jade' : 'border-linea-2'}">{#if checked}<Icono nombre="check" tam={13} />{/if}</span>{e.nombre}
                {/snippet}
              </DropdownMenu.CheckboxItem>
            {/each}
            {#if salidas.empresas.length}
              <DropdownMenu.Separator class="my-1 h-px bg-linea" />
              <DropdownMenu.Item onSelect={() => (salidas.empresas = [])} class="flex h-9 cursor-default items-center rounded-md px-3 text-sm text-tinta-2 outline-none data-highlighted:bg-realce">Ver todas</DropdownMenu.Item>
            {/if}
          </DropdownMenu.Content>
        </DropdownMenu.Portal>
      </DropdownMenu.Root>
    {/if}
  </div>

  <div class="flex flex-wrap items-center gap-2" role="group" aria-label="Estados que se ven">
    {#each ESTADOS as e (e.valor)}
      {@const activa = salidas.estados.includes(e.valor)}
      <button type="button" class={chip(activa)} aria-pressed={activa} title={activa && salidas.estados.length === 1 ? 'Siempre queda un estado a la vista' : undefined} onclick={() => (salidas.estados = marcarEstado(salidas.estados, e.valor, !activa))}>
        {e.etiqueta}{#if porEstado}<span class="tabular-nums {activa ? 'text-papel/70' : 'text-tinta-3'}">{porEstado[e.valor] ?? 0}</span>{/if}
      </button>
    {/each}
    {#if salidas.ruta !== null}
      <span class="inline-flex h-8 items-center gap-1 rounded-full bg-jade-suave pr-1 pl-3 text-sm text-jade">
        <Icono nombre="push-pin-outline" tam={16} />{rutaNombre ?? `Ruta ${salidas.ruta}`}
        <button type="button" class="grid size-6 place-items-center rounded-full hover:bg-papel/60" aria-label="Soltar la ruta" title="Soltar la ruta" onclick={() => (salidas.ruta = null)}><Icono nombre="close" tam={15} /></button>
      </span>
    {/if}
  </div>
</section>
