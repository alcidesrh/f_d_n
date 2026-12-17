<script lang="ts">
  /**
   * El boleto de lo que va a pagar: cuánto tiempo le queda (la reserva vence),
   * cada viaje con su ruta, la hora de subida y los asientos, y la moneda del
   * cobro (quetzales por defecto o dólares con la tasa del día; la factura sale
   * siempre en quetzales). El botón de pagar lo pone quien lo usa, abajo.
   */
  import type { Snippet } from 'svelte'
  import { onMount } from 'svelte'
  import { carrito } from '#lib/compra/carrito.svelte.ts'
  import { configuracion } from '#lib/compra/catalogos.svelte.ts'
  import HoraSubida from '#lib/compra/HoraSubida.svelte'
  import { duracion, hora, restante } from '#lib/dominio/modelo.ts'
  import type { MonedaPago, ViajeCarrito } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import Icono from '#lib/ui/Icono.svelte'

  let {
    moneda = $bindable('GTQ'),
    bloqueada = false,
    alVencer,
    children,
  }: { moneda?: MonedaPago; bloqueada?: boolean; alVencer: () => void; children?: Snippet } = $props()

  const lengua = usarIdioma()
  let ahora = $state(Date.now())
  const tiempo = $derived(restante(carrito.datos?.expira ?? null, ahora))
  const poco = $derived(tiempo.segundos < 120)
  const avance = $derived(Math.max(0, Math.min(100, (tiempo.segundos / ((configuracion.valor?.reservaMinutos ?? 15) * 60)) * 100)))
  const dolares = $derived(carrito.datos?.totalDolares ?? null)
  const duracionDe = (v: ViajeCarrito) => (v.salida.salidaPrecision === 'desconocida' ? null : duracion(v.salida.salidaOrigen, v.salida.llegada))

  onMount(() => {
    const reloj = setInterval(() => {
      ahora = Date.now()
      if (!carrito.vacio && tiempo.segundos === 0) alVencer()
    }, 1000)
    return () => clearInterval(reloj)
  })
</script>

<div class="boleto overflow-hidden">
  <div class="tiempo px-5 pb-4 pt-5" class:tiempo--poco={poco} role="timer" aria-label={lengua.t('pago.tiempoAria', { tiempo: tiempo.texto })}>
    <div class="flex items-baseline justify-between gap-3">
      <span class="flex items-center gap-1.5 text-sm font-medium"><Icono nombre="reloj" tam={18} />{lengua.t('pago.tiempoTitulo')}</span>
      <span class="hora text-2xl">{tiempo.texto}</span>
    </div>
    <div class="mt-2 h-1 overflow-hidden rounded-full bg-black/10">
      <div class="barra h-full rounded-full" style:width="{avance}%"></div>
    </div>
    <p class="mt-2 text-xs opacity-75">{lengua.t('pago.tiempoAyuda')}</p>
  </div>

  <div class="px-5 py-5">
    <h2 id="resumen-compra" class="text-lg font-bold text-flota">{lengua.t('pago.resumen')}</h2>
    <p class="text-sm text-grava">{lengua.t('pago.verifique')}</p>

    <ol class="mt-4 flex flex-col gap-5">
      {#each carrito.viajes as v, i (`${v.salida.id}-${v.trayecto.id}`)}
        <li class="flex flex-col gap-3">
          {#if carrito.viajes.length === 2}
            <span class="text-sm font-semibold {i === 0 ? 'text-flota' : 'text-naranja-2'}">{lengua.t(i === 0 ? 'salidas.ida' : 'salidas.regreso')}</span>
          {/if}
          <div class="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
            <span class="punto mt-1.5"></span>
            <div>
              <p class="font-semibold leading-snug">{v.trayecto.origen}</p>
              <p class="text-sm text-tinta"><HoraSubida s={v.salida} /></p>
            </div>
            <span class="tramo" aria-hidden="true"></span>
            <p class="py-2 text-xs text-grava">{#if duracionDe(v)}<span class="sr-only">{lengua.t('pago.duracion')}</span>{duracionDe(v)}{/if}</p>
            <span class="punto punto--lleno mt-1.5"></span>
            <div>
              <p class="font-semibold leading-snug">{v.trayecto.destino}</p>
              {#if v.salida.llegada}<p class="text-sm text-grava">{lengua.t('salidas.llega')} <span class="cifras">{hora(v.salida.llegada, lengua.region)}</span></p>{/if}
            </div>
          </div>
          <ul class="flex flex-wrap gap-1.5" aria-label={lengua.t('croquis.elegidos')}>
            {#each v.asientos as a (a.asiento)}
              <li class="asiento-chip"><span class="cifras font-semibold">{a.numero}</span><span class="text-grava">{a.precio.texto}</span></li>
            {/each}
          </ul>
          {#if carrito.viajes.length > 1}
            <p class="flex justify-between text-sm"><span class="text-grava">{lengua.t('pago.subtotal')}</span><span class="cifras font-semibold">{v.total.texto}</span></p>
          {/if}
        </li>
      {/each}
    </ol>

    {#if dolares}
      <div class="mt-5 flex flex-col gap-1.5">
        <span id="pago-moneda" class="text-sm font-medium">{lengua.t('pago.moneda')}</span>
        <div class="grid grid-cols-2 gap-1 rounded-xl bg-cielo p-1" role="radiogroup" aria-labelledby="pago-moneda">
          {#each [{ valor: 'GTQ', simbolo: 'Q', etiqueta: 'pago.quetzales' }, { valor: 'USD', simbolo: 'US$', etiqueta: 'pago.dolares' }] as const as m (m.valor)}
            <button type="button" role="radio" aria-checked={moneda === m.valor} disabled={bloqueada} class="moneda" class:moneda--activa={moneda === m.valor} onclick={() => (moneda = m.valor)}>
              <span class="font-semibold">{m.simbolo}</span><span>{lengua.t(m.etiqueta)}</span>
            </button>
          {/each}
        </div>
        {#if moneda === 'USD'}<p class="text-xs text-grava">{lengua.t('pago.facturaQuetzales')}</p>{/if}
      </div>
    {/if}
  </div>

  {#if children}
    <div class="perforacion"></div>
    <div class="px-5 py-5">{@render children()}</div>
  {/if}
</div>

<style>
  .tiempo {
    background: var(--color-flota-suave);
    color: var(--color-flota);
  }
  .tiempo .barra {
    background: var(--color-flota);
    transition: width 1s linear;
  }
  .tiempo--poco {
    background: var(--color-aviso-suave);
    color: var(--color-aviso);
  }
  .tiempo--poco .barra {
    background: var(--color-naranja);
  }
  .punto {
    width: 0.75rem;
    height: 0.75rem;
    border-radius: 999px;
    border: 2.5px solid var(--color-flota);
    background: var(--color-papel);
  }
  .punto--lleno {
    background: var(--color-flota);
  }
  .tramo {
    justify-self: center;
    width: 0;
    border-left: 2px dashed var(--color-linea-2);
  }
  .asiento-chip {
    display: inline-flex;
    align-items: baseline;
    gap: 0.375rem;
    padding: 0.25rem 0.625rem;
    border-radius: 0.5rem;
    background: var(--color-cielo);
    font-size: 0.875rem;
  }
  .moneda {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 0.375rem;
    border-radius: 0.6rem;
    padding: 0.5rem 0.75rem;
    color: var(--color-grava);
    font-size: 0.875rem;
  }
  .moneda--activa {
    background: var(--color-papel);
    color: var(--color-flota);
    box-shadow: 0 1px 3px oklch(0.3 0.085 258 / 0.18);
  }
  .moneda:disabled {
    opacity: 0.6;
  }
  @media (prefers-reduced-motion: reduce) {
    .tiempo .barra {
      transition: none;
    }
  }
</style>
