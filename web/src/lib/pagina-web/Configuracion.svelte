<script lang="ts">
  /**
   * Configuración de la venta en la página: mantenimiento, venta en línea,
   * recargo sobre la tarifa, tipo de cambio del dólar y cierre antes de cada
   * salida. Los cambios rigen para los carritos nuevos: un pago ya iniciado
   * se cobra con lo que tenía. También las reglas con las que el cliente
   * modifica o pospone su compra desde «Mis compras».
   */
  import { HttpError, textoDeError } from '#lib/api/http.ts'
  import { quetzales } from '#lib/dominio/pagina-web/filtro.ts'
  import type { ConfiguracionPagina } from '#lib/dominio/pagina-web/tipos.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Interruptor from '#lib/ui/Interruptor.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { fetchConfiguracion, guardarConfiguracion } from './api.ts'

  let config = $state.raw<ConfiguracionPagina | null>(null)
  let form = $state({
    ventaEnLinea: true,
    mantenimiento: false,
    tasaDolar: 7 as number | null,
    recargo: 0 as number | null,
    cierre: 60 as number | null,
    porAsiento: 2 as number | null,
    minutos: 60 as number | null,
    penalizacion: 0 as number | null,
    penalizacionPorAsiento: false,
    posponerMinutos: 120 as number | null,
  })
  let guardando = $state(false)
  let error = $state('')

  const ejemplo = $derived(quetzales(Math.round(10000 * (1 + (form.recargo ?? 0) / 100))))
  const ejemploDolar = $derived(form.tasaDolar ? `US$ ${(Math.round(10000 / form.tasaDolar) / 100).toFixed(2)}` : '—')
  const cambio = $derived(
    !!config &&
      (form.ventaEnLinea !== config.ventaEnLinea ||
        form.mantenimiento !== config.mantenimiento ||
        Number(form.tasaDolar ?? 0) !== Number(config.tasaDolar) ||
        Number(form.recargo ?? 0) !== Number(config.recargoPorciento) ||
        form.cierre !== config.cierreMinutos ||
        form.porAsiento !== config.modificaciones.porAsiento ||
        form.minutos !== config.modificaciones.minutos ||
        Number(form.penalizacion ?? 0) !== Number(config.modificaciones.penalizacion) ||
        form.penalizacionPorAsiento !== config.modificaciones.penalizacionPorAsiento ||
        form.posponerMinutos !== config.modificaciones.posponerMinutos),
  )

  /** Hasta qué hora se modifica (o pospone) una salida de las 8:30 con esos minutos antes. */
  function limiteDe830(antes: number | null) {
    const minutos = 8 * 60 + 30 - (antes ?? 0)
    const dia = ((minutos % 1440) + 1440) % 1440
    const hora = `${Math.floor(dia / 60)}:${String(dia % 60).padStart(2, '0')}`
    return minutos < 0 ? `${hora} del día anterior` : hora
  }
  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))

  function aplicar(c: ConfiguracionPagina) {
    config = c
    form = {
      ventaEnLinea: c.ventaEnLinea,
      mantenimiento: c.mantenimiento,
      tasaDolar: Number(c.tasaDolar),
      recargo: Number(c.recargoPorciento),
      cierre: c.cierreMinutos,
      porAsiento: c.modificaciones.porAsiento,
      minutos: c.modificaciones.minutos,
      penalizacion: Number(c.modificaciones.penalizacion),
      penalizacionPorAsiento: c.modificaciones.penalizacionPorAsiento,
      posponerMinutos: c.modificaciones.posponerMinutos,
    }
  }

  $effect(() => {
    fetchConfiguracion().then(aplicar).catch((e) => (error = textoDeError(e)))
  })

  async function guardar(ev: SubmitEvent) {
    ev.preventDefault()
    guardando = true
    error = ''
    try {
      aplicar(
        await guardarConfiguracion({
          ventaEnLinea: form.ventaEnLinea,
          recargoPorciento: String(form.recargo ?? 0),
          cierreMinutos: form.cierre ?? 60,
          tasaDolar: String(form.tasaDolar ?? 7),
          mantenimiento: form.mantenimiento,
          modificaciones: {
            porAsiento: form.porAsiento ?? 0,
            minutos: form.minutos ?? 0,
            penalizacion: String(form.penalizacion ?? 0),
            penalizacionPorAsiento: form.penalizacionPorAsiento,
            posponerMinutos: form.posponerMinutos ?? 0,
          },
        }),
      )
      avisos.exito('Configuración de la página guardada')
    } catch (e) {
      const cuerpo = e instanceof HttpError ? (e.body as { error?: string } | null) : null
      error = cuerpo?.error ?? textoDeError(e)
    } finally {
      guardando = false
    }
  }
</script>

<div class="grid grid-cols-1 gap-6 @4xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
  {#if !config}
    {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{:else}<div class="h-96 animate-pulse rounded-lg bg-realce"></div>{/if}
  {:else}
    {@const l = config.limites}
    <form class="flex flex-col gap-5" onsubmit={guardar}>
      <div class="relative overflow-hidden rounded-lg border p-4 pl-5 transition-colors {form.mantenimiento ? 'border-ambar/40 bg-ambar-suave' : 'border-linea bg-papel'}">
        {#if form.mantenimiento}<span class="absolute inset-y-0 left-0 w-1 bg-ambar"></span>{/if}
        <Interruptor activo={form.mantenimiento} oncambio={(v) => (form.mantenimiento = v)}>
          <span class="inline-flex items-center gap-1.5 font-medium"><Icono nombre="build-outline" tam={18} />Página en mantenimiento</span>
        </Interruptor>
        <p class="mt-1.5 text-xs text-tinta-2">
          Encendido, toda dirección de transportesfuentedelnorte.com lleva a una página de «¡Pronto de vuelta!» y no se vende en línea. Los pagos que ya están en curso terminan.
          Aquí, en el sistema, la página se sigue viendo en <a href="/pagina/" target="_blank" rel="noopener" class="underline underline-offset-2">/pagina/</a> para revisarla.
        </p>
      </div>

      <div>
        <Interruptor activo={form.ventaEnLinea} oncambio={(v) => (form.ventaEnLinea = v)}><span class="font-medium">Venta en línea activa</span></Interruptor>
        <p class="mt-1 text-xs text-tinta-2">Apagada, la página muestra los horarios pero no vende.</p>
      </div>

      <Campo etiqueta="Recargo sobre la tarifa (%)" para="pw-recargo" ayuda="Se suma al precio de cada asiento vendido en la página (no en taquilla). Una tarifa de Q 100.00 se vende en {ejemplo}.">
        <input id="pw-recargo" type="number" inputmode="decimal" class="{control} tabular-nums" min="0" max={l.recargoMaximo} step="0.01" required bind:value={form.recargo} />
      </Campo>

      <Campo etiqueta="Tipo de cambio del dólar (quetzales por US$ 1)" para="pw-tasa" ayuda="Al pagar, el cliente elige quetzales (por defecto) o dólares. En dólares se cobra el total convertido con esta tasa; la venta y la factura quedan en quetzales. Una compra de Q 100.00 se cobra {ejemploDolar}.">
        <input id="pw-tasa" type="number" inputmode="decimal" class="{control} tabular-nums" min={l.tasaDolarMinima} max={l.tasaDolarMaxima} step="0.0001" required bind:value={form.tasaDolar} />
      </Campo>

      <Campo etiqueta="Cierre de la venta en línea (minutos antes de la salida)" para="pw-cierre" ayuda="Mínimo {l.cierreMinimo}: los asientos apartados se liberan a más tardar 30 minutos antes de salir.">
        <input id="pw-cierre" type="number" inputmode="numeric" class="{control} tabular-nums" min={l.cierreMinimo} max={l.cierreMaximo} step="1" required bind:value={form.cierre} />
      </Campo>

      <fieldset class="flex flex-col gap-5 rounded-lg border border-linea p-4">
        <legend class="px-1 text-sm font-semibold">Cambios que hace el cliente en «Mis compras»</legend>

        <Campo etiqueta="Reasignaciones de un mismo asiento" para="pw-asiento" ayuda="Veces que el cliente puede cambiar la hora, la ruta, el asiento o la clase de un mismo asiento comprado. Con 0, el cliente no puede modificar sus compras.">
          <input id="pw-asiento" type="number" inputmode="numeric" class="{control} tabular-nums" min="0" max={l.modificacionesMaximo} step="1" required bind:value={form.porAsiento} />
        </Campo>

        <Campo etiqueta="Tiempo mínimo antes de la salida para modificar (minutos)" para="pw-minutos" ayuda="Con {form.minutos ?? 0} minutos, una salida de las 8:30 se puede modificar hasta las {limiteDe830(form.minutos)}.">
          <input id="pw-minutos" type="number" inputmode="numeric" class="{control} tabular-nums" min="0" max={l.modificacionMinutosMaximo} step="1" required bind:value={form.minutos} />
        </Campo>

        <Campo etiqueta="Penalización por modificar (Q)" para="pw-penalizacion" ayuda="Con 0 no hay penalización. Se suma a la diferencia de precio y va en la factura. Agregar asientos no se penaliza.">
          <input id="pw-penalizacion" type="number" inputmode="decimal" class="{control} tabular-nums" min="0" max={l.penalizacionMaxima} step="0.01" required bind:value={form.penalizacion} />
        </Campo>

        <div>
          <Interruptor activo={form.penalizacionPorAsiento} deshabilitado={!form.penalizacion} oncambio={(v) => (form.penalizacionPorAsiento = v)}>
            <span class="font-medium">Cobrar la penalización por cada asiento cambiado</span>
          </Interruptor>
          <p class="mt-1 text-xs text-tinta-2">Apagado, se cobra una sola vez por modificación.</p>
        </div>

        <Campo etiqueta="Tiempo mínimo antes de la salida para posponer (minutos)" para="pw-posponer"
          ayuda="El asiento queda libre para otro pasajero y el boleto queda pendiente hasta que el cliente lo agenda en otro asiento del mismo precio. La factura y el cobro no cambian. Con {form.posponerMinutos ?? 0} minutos, una salida de las 8:30 se pospone hasta las {limiteDe830(form.posponerMinutos)}.">
          <input id="pw-posponer" type="number" inputmode="numeric" class="{control} tabular-nums" min="0" max={l.modificacionMinutosMaximo} step="1" required bind:value={form.posponerMinutos} />
        </Campo>
      </fieldset>

      {#if error}<p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>{/if}
      <div class="flex flex-wrap items-center justify-between gap-3">
        <span class="text-xs text-tinta-3">
          {#if config.actualizadaEn}Último cambio: {fechaHora(config.actualizadaEn)}{config.actualizadaPor ? `, por ${config.actualizadaPor}` : ''}{/if}
        </span>
        <Boton type="submit" variante="principal" icono="save-outline" ocupado={guardando} disabled={!cambio}>Guardar</Boton>
      </div>
    </form>
  {/if}

  <aside class="text-sm text-tinta-2 @4xl:pt-1">
    <h3 class="mb-2 font-semibold text-tinta">Cómo funciona</h3>
    <ul class="flex list-disc flex-col gap-2 pl-4 marker:text-tinta-3">
      <li>El cliente elige asientos; al pulsar «Pagar asientos» se apartan (en taquilla se ven ocupados) por 15 minutos, que se extienden mientras paga.</li>
      <li>Si no termina, se liberan solos y los croquis abiertos se actualizan.</li>
      <li>Pago en dólares: el cliente lo elige en el último paso. El banco cobra en dólares con la tasa vigente al empezar el pago; si la tasa cambia después, ese pago no cambia.</li>
      <li>Ida y vuelta: un cobro con el comercio de la empresa de la ida y una venta (y factura) por viaje.</li>
      <li>«Mis compras»: el cliente entra sin contraseña (con el navegador donde compró, el enlace del correo del boleto o su correo y el ID del boleto), descarga la factura de sus viajes pasados y modifica los próximos. No puede anular ni cancelar.</li>
      <li>Posponer: el cliente elige qué asientos pospone (al menos uno); quedan libres y aparecen arriba en «Mis compras» como pendientes, con «Agendar» para elegir otro asiento del mismo precio.</li>
      <li>Al modificar, el asiento más caro paga la diferencia y el más barato no se reembolsa. Si cambia lo que lleva la factura, se anula y se emite otra.</li>
    </ul>
  </aside>
</div>
