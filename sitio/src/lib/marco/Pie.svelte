<script lang="ts">
  /** Pie: contacto, enlaces y lo que conviene saber de la venta en línea. */
  import { onMount } from 'svelte'
  import InstalarApp from '#lib/app/InstalarApp.svelte'
  import { configuracion } from '#lib/compra/catalogos.svelte.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'
  import { CONTACTO } from '#lib/i18n/contenido/index.ts'
  import Icono from '#lib/ui/Icono.svelte'
  import { ENLACES } from './enlaces.ts'
  import Marca from './Marca.svelte'

  const lengua = usarIdioma()
  const anio = new Date().getFullYear()
  onMount(() => void configuracion.cargar())
</script>

<footer class="mt-20 bg-flota text-[oklch(0.9_0.02_258)]">
  <div class="contenedor grid gap-10 py-12 md:grid-cols-[1.2fr_1fr_1fr]">
    <section class="flex flex-col gap-5">
      <Marca claro />
      <ul class="flex flex-col gap-2.5 text-sm">
        <li class="flex gap-2.5"><Icono nombre="escudo" tam={18} class="mt-0.5 opacity-70" />{lengua.t('pie.pagoSeguro')}</li>
        <li class="flex gap-2.5"><Icono nombre="descargar" tam={18} class="mt-0.5 opacity-70" />{lengua.t('pie.boletoCorreo')}</li>
        {#if configuracion.valor}
          <li class="flex gap-2.5"><Icono nombre="reloj" tam={18} class="mt-0.5 opacity-70" />{lengua.t('pie.cierre', { minutos: configuracion.valor.cierreMinutos })}</li>
        {/if}
      </ul>
      <InstalarApp donde="pie" />
    </section>

    <section>
      <h2 class="text-sm font-semibold text-papel">{lengua.t('pie.atencion')}</h2>
      <ul class="mt-4 flex flex-col gap-3 text-sm">
        <li><a href={CONTACTO.telefonoEnlace} class="enlace"><Icono nombre="telefono" tam={18} />{lengua.t('pie.telefono')} <span class="cifras">{CONTACTO.telefono}</span></a></li>
        <li><a href={CONTACTO.whatsapp} target="_blank" rel="noopener" class="enlace"><Icono nombre="chat" tam={18} />{lengua.t('pie.whatsapp')} <span class="cifras">{CONTACTO.telefono}</span></a></li>
        <li><a href={CONTACTO.rentaEnlace} class="enlace"><Icono nombre="bus" tam={18} />{lengua.t('pie.renta')} <span class="cifras">{CONTACTO.renta}</span></a></li>
        <li class="flex gap-2"><Icono nombre="lugar" tam={18} class="mt-0.5" /><span>{lengua.t('pie.oficina')}: {CONTACTO.direccion}</span></li>
        <li><a href={CONTACTO.facebook} target="_blank" rel="noopener" class="enlace"><Icono nombre="abrir" tam={18} />Facebook</a></li>
      </ul>
    </section>

    <nav aria-label={lengua.t('nav.menu')}>
      <h2 class="text-sm font-semibold text-papel">{lengua.t('nav.menu')}</h2>
      <ul class="mt-4 grid grid-cols-2 gap-3 text-sm md:grid-cols-1">
        {#each ENLACES as e (e.ruta)}
          <li><a href={lengua.ruta(e.ruta)} class="enlace">{lengua.t(e.texto)}</a></li>
        {/each}
      </ul>
    </nav>
  </div>
  <p class="contenedor border-t border-white/10 py-5 text-xs opacity-70">{lengua.t('pie.derechos', { anio })}</p>
</footer>

<style>
  .enlace {
    display: inline-flex;
    align-items: center;
    gap: 0.5rem;
    text-decoration: none;
    transition: color 120ms;
  }
  .enlace:hover {
    color: var(--color-papel);
    text-decoration: underline;
    text-underline-offset: 3px;
  }
</style>
