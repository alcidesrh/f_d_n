<script lang="ts">
  /**
   * Detalle de la compra: los viajes con sus asientos y el total, el cliente
   * (buscar, registrar o consumidor final) y «Enviar boleto a», opcional. El
   * cobro sale del saldo de la agencia.
   */
  import { goto } from '$app/navigation'
  import { onMount } from 'svelte'
  import { ventaAgencia as v, type Tramo } from '#lib/agencia/app/venta.svelte.ts'
  import { correoValido, horaDeSalida, siglasRuta } from '#lib/dominio/agencia/app-venta.ts'
  import { hora } from '#lib/dominio/venta/modelo.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import ClienteBuscador from '#lib/venta/ClienteBuscador.svelte'
  import { vibrar } from '#lib/pwa/telefono.svelte.ts'

  /** El correo del cliente, para no escribirlo (no se usa solo). */
  const sugerido = $derived(v.cliente?.email && !v.cliente.comodin && v.correo.trim() === '' ? v.cliente.email : '')
  const correoMal = $derived(!correoValido(v.correo))
  const saldo = $derived(v.contexto?.agencia?.saldo ?? null)
  const alcanza = $derived(!saldo || !v.total || saldo.centavos >= v.total.centavos)

  const dia = new Intl.DateTimeFormat('es-GT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Guatemala' })
  const cuando = (t: Tramo) => `${dia.format(new Date(horaDeSalida(t.salida)))}, ${hora(horaDeSalida(t.salida))}`

  /** Números de asiento (lo que ve el pasajero), no ids. */
  function numeros(t: Tramo): (number | string)[] {
    const porId = new Map((t.detalle?.croquis ?? []).flatMap((e) => (e.tipo === 'asiento' && e.id != null ? [[e.id, e.numero] as const] : [])))
    return t.seleccion.map((id) => porId.get(id) ?? id)
  }

  const atras = () => goto(`/agencia/asientos?tramo=${v.idaYVuelta ? 'regreso' : 'ida'}`)

  async function vender() {
    const r = await v.vender()
    if (!r) return
    void vibrar(r.error ? 'aviso' : 'exito')
    void goto('/agencia/resultado')
  }

  onMount(() => {
    if (!v.tramosElegidos.length) {
      void goto('/agencia', { replaceState: true })
      return
    }
    void v.cargarContexto()
  })
</script>

{#if v.tramosElegidos.length}
  <div class="flex flex-1 flex-col gap-5">
    <section class="overflow-hidden rounded-lg bg-asfalto text-sobre-asfalto" aria-label="La compra">
      {#each v.tramosElegidos as t, i (t.salida.id)}
        <div class="flex flex-col gap-1 border-b border-white/10 px-4 py-3">
          <span class="flex items-baseline justify-between gap-3">
            <span class="letrero text-lg font-bold">{v.idaYVuelta ? (i === 0 ? 'Ida' : 'Regreso') : 'Viaje'} {siglasRuta(t.salida.ruta)}</span>
            <span class="text-sm font-semibold tabular-nums">{t.cotizacion?.total.texto ?? ''}</span>
          </span>
          <span class="text-sm text-sobre-asfalto/70 first-letter:uppercase">{cuando(t)}</span>
          <span class="text-sm">{t.seleccion.length === 1 ? 'Asiento' : 'Asientos'} <span class="font-semibold tabular-nums">{numeros(t).join(', ')}</span></span>
        </div>
      {/each}
      <div class="flex items-baseline justify-between gap-3 px-4 py-3">
        <span class="text-sm text-sobre-asfalto/70">Total</span>
        <span class="letrero text-3xl font-bold text-jade-asfalto tabular-nums">{v.total?.texto ?? '—'}</span>
      </div>
    </section>

    {#if saldo}
      <p class="-mt-3 text-sm {alcanza ? 'text-tinta-2' : 'rounded-md bg-ambar-suave px-3 py-2 text-ambar'}">
        {alcanza ? `Se descuenta del saldo de la agencia, que tiene ${saldo.texto}.` : `El saldo de la agencia (${saldo.texto}) no alcanza para esta compra. Registra un depósito y espera a que la oficina lo acredite.`}
      </p>
    {/if}

    <Campo etiqueta="Cliente" para="agencia-cliente">
      <ClienteBuscador id="agencia-cliente" cliente={v.cliente} onelegir={(c) => (v.cliente = c)} conComodin />
    </Campo>

    <Campo etiqueta="Enviar boleto a (opcional)" para="agencia-correo" error={correoMal ? 'Revisa el correo o déjalo vacío.' : null}>
      <input id="agencia-correo" class={control} type="email" inputmode="email" autocomplete="email" placeholder="correo@ejemplo.com" aria-invalid={correoMal} bind:value={v.correo} />
      {#if !correoMal && sugerido}
        <button type="button" class="self-start text-sm text-jade hover:underline" onclick={() => (v.correo = sugerido)}>Usar {sugerido}</button>
      {/if}
    </Campo>

    <footer class="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] mt-auto flex justify-between gap-2 bg-anden py-2">
      <Boton tam="lg" onclick={atras}>Atrás</Boton>
      <Boton variante="principal" tam="lg" icono="confirmation-number" class="flex-1" disabled={!v.listoParaVender} ocupado={v.vendiendo} onclick={vender}>
        Vender {v.total ? v.total.texto : ''}
      </Boton>
    </footer>
  </div>
{/if}
