<script lang="ts">
  /** La salida de regreso: el viaje inverso al de la ida, el día que se elija (por defecto, el de la ida). */
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import ListaSalidas from '#lib/agencia/app/ListaSalidas.svelte'
  import { ventaAgencia as v } from '#lib/agencia/app/venta.svelte.ts'
  import { horaDeSalida, nombreRuta } from '#lib/dominio/agencia/app-venta.ts'
  import { diaISO } from '#lib/dominio/venta/modelo.ts'
  import type { SalidaResumen } from '#lib/dominio/venta/types.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { control } from '#lib/ui/estilos.ts'

  const ida = $derived(v.tramos.ida)
  /** No se regresa antes del día de la ida. */
  const minimo = $derived(ida ? diaISO(new Date(horaDeSalida(ida.salida))) : diaISO(new Date()))

  function mover(dias: number) {
    const d = new Date(`${v.fechaRegreso}T12:00:00`)
    d.setDate(d.getDate() + dias)
    cambiar(diaISO(d))
  }

  function cambiar(iso: string) {
    if (!iso || iso < minimo || iso === v.fechaRegreso) return
    v.fechaRegreso = iso
    void v.cargarRegresos()
  }

  function elegir(s: SalidaResumen) {
    void v.elegirSalida('regreso', s)
    void goto('/agencia/asientos?tramo=regreso')
  }

  onMount(() => {
    if (!v.tramos.ida) {
      void goto('/agencia', { replaceState: true })
      return
    }
    if (v.fechaRegreso < minimo) v.fechaRegreso = minimo
    void v.cargarRegresos()
  })
</script>

{#if ida}
  <div class="flex flex-col gap-4">
    <div>
      <p class="text-xs text-tinta-3">Regreso</p>
      <p class="font-semibold">{nombreRuta({ origen: ida.salida.ruta.destino, destino: ida.salida.ruta.origen })}</p>
    </div>

    <div class="flex items-center gap-2">
      <button type="button" class="grid size-10 place-items-center rounded-md border border-linea-2 bg-papel hover:bg-realce disabled:opacity-40" aria-label="Día anterior" disabled={v.fechaRegreso <= minimo} onclick={() => mover(-1)}><Icono nombre="chevron-left" /></button>
      <label class="flex-1">
        <span class="sr-only">Día del regreso</span>
        <input type="date" class={control} min={minimo} value={v.fechaRegreso} onchange={(e) => cambiar(e.currentTarget.value)} />
      </label>
      <button type="button" class="grid size-10 place-items-center rounded-md border border-linea-2 bg-papel hover:bg-realce" aria-label="Día siguiente" onclick={() => mover(1)}><Icono nombre="chevron-right" /></button>
    </div>

    {#if v.error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{v.error}</p>{/if}
    <ListaSalidas salidas={v.regresos} cargando={v.cargandoRegreso} elegida={v.tramos.regreso?.salida.id ?? null} vacio="No hay salidas de regreso este día." onelegir={elegir} />

    <a href="/agencia/asientos?tramo=ida" class="inline-flex items-center gap-1.5 self-start rounded-md px-3 py-2 text-sm text-tinta-2 hover:bg-realce"><Icono nombre="arrow-back" tam={18} />Asientos de la ida</a>
  </div>
{/if}
