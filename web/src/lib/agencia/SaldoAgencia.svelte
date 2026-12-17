<script lang="ts">
  /**
   * El saldo de una agencia dentro de su formulario. El saldo no se edita:
   * cada cambio es un movimiento. Un depósito registrado aquí queda
   * acreditado en el acto, con la bonificación de la agencia; un ajuste
   * suma o descuenta con una observación (permiso `agencia.acreditar`).
   */
  import type { EstadoAgencia } from '#lib/dominio/venta/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Campo from '#lib/ui/Campo.svelte'
  import Pastilla from '#lib/ui/Pastilla.svelte'
  import Segmentado from '#lib/ui/Segmentado.svelte'
  import { control } from '#lib/ui/estilos.ts'
  import { ajustarAgencia, depositarAgencia, errorVenta, fetchSaldoAgencia } from '#lib/venta/api.ts'
  import TablaMovimientos from './TablaMovimientos.svelte'

  let { agenciaId }: { agenciaId: number | null } = $props()

  let estado = $state.raw<EstadoAgencia | null>(null)
  let error = $state('')
  let guardando = $state(false)
  let tipo = $state<'deposito' | 'ajuste'>('deposito')
  let importe = $state('')
  let referencia = $state('')
  let observacion = $state('')
  let errores = $state<Record<string, string>>({})

  async function cargar(id: number) {
    error = ''
    try {
      estado = await fetchSaldoAgencia(id)
    } catch (x) {
      error = errorVenta(x)?.error ?? 'No se pudo cargar el saldo.'
    }
  }
  $effect(() => {
    if (agenciaId !== null) void cargar(agenciaId)
  })

  async function registrar(e: SubmitEvent) {
    e.preventDefault()
    if (agenciaId === null) return
    const centavos = Math.round(Number(importe.replace(',', '.')) * 100)
    const mal: Record<string, string> = {}
    if (!importe.trim() || !Number.isFinite(centavos) || centavos === 0) mal.importe = 'Escribe un importe distinto de cero.'
    else if (tipo === 'deposito' && centavos < 0) mal.importe = 'Un depósito no puede ser negativo.'
    if (tipo === 'deposito' && !referencia.trim()) mal.referencia = 'Escribe el número de la boleta.'
    if (tipo === 'ajuste' && !observacion.trim()) mal.observacion = 'Escribe el motivo del ajuste.'
    errores = mal
    if (Object.keys(mal).length) return
    guardando = true
    try {
      estado =
        tipo === 'deposito'
          ? await depositarAgencia(agenciaId, { importe: centavos, referencia: referencia.trim(), observacion: observacion.trim() || undefined, bonificacion: true })
          : await ajustarAgencia(agenciaId, { importe: centavos, observacion: observacion.trim() })
      avisos.exito(tipo === 'deposito' ? 'Depósito acreditado.' : 'Ajuste registrado.')
      importe = referencia = observacion = ''
    } catch (x) {
      avisos.error(errorVenta(x)?.error ?? 'No se pudo registrar el movimiento.')
    } finally {
      guardando = false
    }
  }
</script>

{#if agenciaId === null}
  <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">Agrega la agencia para registrar sus depósitos.</p>
{:else if error}
  <p class="rounded-md bg-rojo-suave p-3 text-sm text-rojo" role="alert">{error}</p>
{:else if !estado}
  <div class="h-64 animate-pulse rounded-lg bg-realce" aria-hidden="true"></div>
{:else}
  <div class="flex flex-col gap-4">
    <div class="flex flex-wrap items-end justify-between gap-3 rounded-lg bg-asfalto px-5 py-4 text-sobre-asfalto">
      <div>
        <p class="text-sm text-sobre-asfalto/70">Saldo disponible</p>
        <p class="letrero text-4xl font-bold tabular-nums">{estado.saldo.texto}</p>
      </div>
      {#if estado.porcentajeBonificacion}<Pastilla etiqueta="Bonifica {estado.porcentajeBonificacion} % de cada depósito" severidad="info" />{/if}
    </div>

    {#if estado.puedeAcreditar}
      <!-- Va fuera del formulario de la agencia: no se anidan formularios. -->
      <form class="flex flex-col gap-4 rounded-lg border border-linea bg-papel p-4" novalidate onsubmit={registrar}>
        <Segmentado etiqueta="Tipo de movimiento" opciones={[{ id: 'deposito', nombre: 'Depósito' }, { id: 'ajuste', nombre: 'Ajuste' }]} valor={tipo} onelegir={(t) => ((tipo = t as 'deposito' | 'ajuste'), (errores = {}))} />
        <div class="grid gap-4 @xl:grid-cols-3">
          <Campo etiqueta="Importe en quetzales" para="saldo-importe" error={errores.importe} ayuda={tipo === 'ajuste' ? 'Negativo para descontar.' : undefined}>
            <input id="saldo-importe" class={control} inputmode="decimal" placeholder="0.00" bind:value={importe} aria-invalid={!!errores.importe} />
          </Campo>
          {#if tipo === 'deposito'}
            <Campo etiqueta="Número de boleta" para="saldo-referencia" error={errores.referencia}>
              <input id="saldo-referencia" class={control} bind:value={referencia} aria-invalid={!!errores.referencia} />
            </Campo>
          {/if}
          <Campo etiqueta={tipo === 'ajuste' ? 'Motivo del ajuste' : 'Observación'} para="saldo-observacion" error={errores.observacion} class={tipo === 'ajuste' ? '@xl:col-span-2' : ''}>
            <input id="saldo-observacion" class={control} maxlength={tipo === 'ajuste' ? 255 : 200} bind:value={observacion} aria-invalid={!!errores.observacion} />
          </Campo>
        </div>
        <div class="flex justify-end">
          <Boton type="submit" ocupado={guardando}>{tipo === 'deposito' ? 'Acreditar depósito' : 'Registrar ajuste'}</Boton>
        </div>
      </form>
    {/if}

    {#if estado.movimientos.length}
      <TablaMovimientos movimientos={estado.movimientos} />
      <p class="text-xs text-tinta-3">Los últimos 50 movimientos.</p>
    {:else}
      <p class="rounded-lg border border-dashed border-linea-2 p-8 text-center text-sm text-tinta-2">La agencia todavía no tiene movimientos.</p>
    {/if}
  </div>
{/if}
