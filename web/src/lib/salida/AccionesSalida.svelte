<script lang="ts">
  /**
   * Hace lo que se elige en el menú de una salida: abre sus diálogos (ver,
   * bitácora, editar, anular, eliminar), pausa o reanuda la venta, abre los
   * manifiestos o lleva al chequeo y al traslado. Quien lo usa llama a
   * `ejecutar` y recibe `oncambio` cuando la salida cambió.
   */
  import { goto } from '$app/navigation'
  import { textoDeError } from '#lib/api/http.ts'
  import BitacoraDialogo from '#lib/bitacora/BitacoraDialogo.svelte'
  import { resumen, type Operacion } from '#lib/dominio/salida/resultado.ts'
  import type { OpcionesSalidas, ResultadoOperacion, SalidaFila } from '#lib/dominio/salida/types.ts'
  import { avisos } from '#lib/estado/avisos.svelte.ts'
  import { enlace } from '#lib/pantallas.ts'
  import type { AccionSalida } from './acciones.ts'
  import { pausarVenta } from './api.ts'
  import EditarDialogo from './EditarDialogo.svelte'
  import { abrirManifiesto } from './manifiesto.ts'
  import OperacionDialogo from './OperacionDialogo.svelte'
  import ResultadoDialogo from './ResultadoDialogo.svelte'
  import VerDialogo from './VerDialogo.svelte'

  let { opciones, oncambio, onver }: { opciones: OpcionesSalidas | null; oncambio: () => void; onver?: (id: number | null) => void } = $props()

  type Abierto =
    | { tipo: 'ver' | 'bitacora'; id: number }
    | { tipo: 'editar'; salida: SalidaFila }
    | { tipo: 'anular' | 'eliminar'; salida: SalidaFila }
    | { tipo: 'resultado'; resultado: ResultadoOperacion; operacion: Operacion }
  let abierto = $state<Abierto | null>(null)

  /** Abre «Ver» por id (enlaces `?ver=`). */
  export function ver(id: number) {
    abierto = { tipo: 'ver', id }
  }

  export async function ejecutar(accion: AccionSalida, s: SalidaFila) {
    switch (accion) {
      case 'ver':
      case 'bitacora':
        abierto = { tipo: accion, id: s.id }
        if (accion === 'ver') onver?.(s.id)
        break
      case 'editar':
      case 'anular':
      case 'eliminar':
        if (accion === 'editar' && !opciones) return avisos.error('No se pudieron cargar los buses y las empresas. Vuelve a intentarlo.')
        abierto = { tipo: accion, salida: s }
        break
      case 'chequear':
        await goto(enlace('salidas-chequeo', {}, { salida: String(s.id) }) ?? '/salidas/chequeo')
        break
      case 'cambiar-bus':
        await goto(enlace('salida-traslado', { id: s.id }) ?? `/salidas/${s.id}/traslado`)
        break
      case 'pasar-pasajeros':
        await goto(enlace('salida-traslado', { id: s.id }, { modo: 'salida' }) ?? `/salidas/${s.id}/traslado?modo=salida`)
        break
      case 'pausar':
      case 'reanudar':
        try {
          await pausarVenta(s.id, accion === 'pausar')
          avisos.exito(accion === 'pausar' ? `Venta pausada: la salida ${s.id} ya no se ofrece en estaciones, agencias ni la página.` : `La salida ${s.id} vuelve a venderse.`)
          oncambio()
        } catch (e) {
          avisos.error(textoDeError(e) || 'No se pudo cambiar la venta de la salida.')
        }
        break
      case 'manifiesto-interno':
        await abrirManifiesto(s.id, 'interno')
        break
      case 'manifiesto-piloto':
        await abrirManifiesto(s.id, 'piloto')
        break
    }
  }

  /** Tras editar, anular o eliminar: el aviso y, si algunas quedaron igual, por qué. */
  function hecho(r: ResultadoOperacion, operacion: Operacion) {
    const { texto, severidad } = resumen(r, operacion)
    if (severidad === 'success') avisos.exito(texto)
    else if (severidad === 'warning') avisos.aviso(texto)
    else avisos.error(texto)
    abierto = r.omitidas.length ? { tipo: 'resultado', resultado: r, operacion } : null
    oncambio()
  }

  function cerrar() {
    if (abierto?.tipo === 'ver') onver?.(null)
    abierto = null
  }
</script>

{#if abierto?.tipo === 'ver'}
  <VerDialogo id={abierto.id} oncerrar={cerrar} />
{:else if abierto?.tipo === 'bitacora'}
  <BitacoraDialogo tipo="salida" id={abierto.id} oncerrar={cerrar} />
{:else if abierto?.tipo === 'editar' && opciones}
  <EditarDialogo salida={abierto.salida} {opciones} onhecho={(r) => hecho(r, 'editar')} oncerrar={cerrar} />
{:else if abierto?.tipo === 'anular' || abierto?.tipo === 'eliminar'}
  {@const op = abierto.tipo}
  <OperacionDialogo salida={abierto.salida} operacion={op} onhecho={(r) => hecho(r, op)} oncerrar={cerrar} />
{:else if abierto?.tipo === 'resultado'}
  <ResultadoDialogo resultado={abierto.resultado} operacion={abierto.operacion} oncerrar={cerrar} />
{/if}
