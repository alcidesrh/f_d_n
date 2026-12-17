<script lang="ts">
  /** Una compra en línea: el pago, el comprador, cada viaje con sus boletos y su factura y, con `pago.ver`, su transacción en la pasarela. */
  import { etiquetaEstado as etiquetaBoleto } from '#lib/dominio/boleto/listado.ts'
  import { ESTADOS_COMPRA, estadoCompra } from '#lib/dominio/pagina-web/acciones.ts'
  import type { CompraWeb } from '#lib/dominio/pagina-web/tipos.ts'
  import { acceso } from '#lib/estado/acceso.svelte.ts'
  import TransaccionDialogo from '#lib/pago/TransaccionDialogo.svelte'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import Icono from '#lib/ui/Icono.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import { boletoPdf } from './api.ts'
  import { SEVERIDAD_COMPRA } from './estado.ts'

  let { compra, oncerrar }: { compra: CompraWeb; oncerrar: () => void } = $props()

  let transaccion = $state(false)
  const estado = $derived(estadoCompra(compra))
  const verTransaccion = $derived(!!compra.referencia && !!compra.empresa && acceso.puede('pago.ver'))
  const fechaHora = (iso: string) => new Intl.DateTimeFormat('es-GT', { day: '2-digit', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))
  const correo = $derived(compra.ventas[0]?.correoEnviado ?? null)
</script>

{#snippet dato(nombre: string, valor: string, clase = '')}
  <div class="min-w-0">
    <dt class="text-xs text-tinta-3">{nombre}</dt>
    <dd class="mt-0.5 {clase}">{valor}</dd>
  </div>
{/snippet}

<Dialogo titulo="Compra #{compra.id}" ancho="lg" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-5 text-sm">
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <span class="text-2xl font-semibold tabular-nums">{compra.monto.texto}</span>
      <Pastilla etiqueta={ESTADOS_COMPRA[estado].etiqueta} severidad={SEVERIDAD_COMPRA[estado]} />
      {#if Number(compra.recargoPorciento) > 0}<span class="text-tinta-2">incluye {Number(compra.recargoPorciento)} % de recargo web</span>{/if}
    </div>
    {#if compra.mensaje}
      <p class="rounded-md px-3 py-2 {compra.estado === 'completado' ? 'bg-realce text-tinta-2' : 'bg-ambar-suave text-ambar'}">{compra.mensaje}</p>
    {/if}

    <dl class="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
      {@render dato('Comprador', compra.comprador.nombre || '—', 'font-medium')}
      {@render dato('NIT', compra.comprador.nit)}
      {@render dato('Factura a nombre de', compra.comprador.nombreFactura || compra.comprador.nombre || '—')}
      <div class="min-w-0">
        <dt class="text-xs text-tinta-3">Correo</dt>
        <dd class="mt-0.5 break-all">{#if compra.comprador.email}<a class="text-jade hover:underline" href="mailto:{compra.comprador.email}">{compra.comprador.email}</a>{:else}—{/if}</dd>
      </div>
      {@render dato('Teléfono', compra.comprador.telefono || '—')}
      {@render dato('Tarjeta', `${compra.tarjeta.marca ?? '—'}${compra.tarjeta.ultimos4 ? ` ···· ${compra.tarjeta.ultimos4}` : ''}`)}
      {@render dato('Autorización', compra.autorizacion || '—', 'font-mono')}
      {@render dato('Comercio que cobró', compra.empresa?.nombre ?? '—')}
      {@render dato('Iniciada', fechaHora(compra.creado))}
      {@render dato('Último cambio', fechaHora(compra.actualizado))}
      {@render dato('Boleto por correo', correo ? `Enviado el ${fechaHora(correo)}` : 'Sin enviar')}
      {@render dato('Referencia de la pasarela', compra.referencia || '—', 'font-mono text-xs break-all')}
    </dl>

    {#each compra.ventas as v, i (v.id)}
      <section class="rounded-lg border border-linea p-4">
        <h3 class="mb-3 font-semibold">{compra.ventas.length > 1 ? (i === 0 ? 'Ida, ' : 'Regreso, ') : ''}venta {v.codigo}</h3>
        <dl class="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
          {@render dato('Viaje', `${v.origen} a ${v.destino}`)}
          {@render dato('Salida', `${fechaHora(v.salida)}${v.empresa ? `, ${v.empresa}` : ''}`)}
          <div class="sm:col-span-2">
            <dt class="text-xs text-tinta-3">Boletos</dt>
            <dd class="mt-1 flex flex-wrap gap-x-3 gap-y-1.5">
              {#each v.boletos as b (b.id)}
                {@const eb = etiquetaBoleto(b.estado)}
                <span class="inline-flex items-center gap-1.5">Asiento {b.asiento} <Pastilla etiqueta={eb.etiqueta} severidad={eb.severidad} /></span>
              {/each}
            </dd>
          </div>
          {@render dato('Total', v.total.texto, 'tabular-nums')}
          <div>
            <dt class="text-xs text-tinta-3">Factura</dt>
            <dd class="mt-0.5">
              {#if v.factura}
                Serie {v.factura.serie}, DTE {v.factura.numero}
                {#if v.factura.anulada}<Pastilla etiqueta="Anulada" severidad="danger" class="ml-1" />{:else if v.factura.urlPdf}<a class="ml-1 text-jade hover:underline" href={v.factura.urlPdf} target="_blank" rel="noopener">Ver</a>{/if}
              {:else}
                <Pastilla etiqueta={v.facturacion === 'pendiente' ? 'Pendiente' : v.facturacion === 'anulada' ? 'Anulada' : 'No aplica'} severidad={v.facturacion === 'pendiente' ? 'warn' : 'secondary'} />
                {#if v.errorFacturacion}<span class="ml-1 text-xs text-tinta-2">{v.errorFacturacion}</span>{/if}
              {/if}
            </dd>
          </div>
        </dl>
      </section>
    {/each}

    <div class="flex flex-wrap gap-2">
      {#if compra.ventas.length}
        <a href={boletoPdf(compra.token)} target="_blank" rel="noopener" class="inline-flex h-8 items-center gap-2 rounded-md border border-linea-2 px-2.5 text-sm font-medium hover:bg-realce"><Icono nombre="picture-as-pdf-outline" tam={18} />Ver el boleto</a>
      {/if}
      {#if verTransaccion}
        <Boton tam="sm" icono="credit-card-outline" onclick={() => (transaccion = true)}>Transacción en la pasarela</Boton>
      {/if}
    </div>
  </div>
</Dialogo>

{#if transaccion && compra.empresa && compra.referencia}
  <TransaccionDialogo empresa={compra.empresa.id} id={compra.referencia} oncerrar={() => (transaccion = false)} />
{/if}
