<script lang="ts">
  /**
   * Fecha y hora donde sube el pasajero (ADR-030): «aprox.» si es estimada;
   * si no se conoce, la fecha y aparte la hora a la que el bus sale de su origen.
   */
  import { fechaLarga, hora } from '#lib/dominio/modelo.ts'
  import type { HoraSubida } from '#lib/dominio/tipos.ts'
  import { usarIdioma } from '#lib/i18n/contexto.ts'

  let { s }: { s: HoraSubida } = $props()
  const lengua = usarIdioma()
</script>

<span class="first-letter:uppercase"
  >{fechaLarga(s.salidaOrigen, lengua.region)}{#if s.salidaPrecision !== 'desconocida'}, <span class="cifras">{hora(s.salidaOrigen, lengua.region)}</span
    >{#if s.salidaPrecision === 'estimada'}{' '}{lengua.t('salidas.aprox')}{/if}{/if}</span
>
{#if s.salidaPrecision === 'desconocida'}
  <span class="block text-xs font-normal text-grava">{lengua.t('salidas.sinHora', { origen: s.rutaOrigen ?? '', hora: hora(s.salidaOrigen, lengua.region) })}</span>
{/if}
