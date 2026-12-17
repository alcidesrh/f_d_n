<script lang="ts">
  /** Las salidas que una operación dejó como estaban, agrupadas por el motivo. */
  import { omitidasPorMotivo, resumen, type Operacion } from '#lib/dominio/salida/resultado.ts'
  import type { ResultadoOperacion } from '#lib/dominio/salida/types.ts'
  import Boton from '#lib/ui/Boton.svelte'
  import Dialogo from '#lib/ui/Dialogo.svelte'
  import { fechaMedia } from './formato.ts'

  let { resultado, operacion, oncerrar }: { resultado: ResultadoOperacion; operacion: Operacion; oncerrar: () => void } = $props()
</script>

<Dialogo titulo="Salidas que quedaron igual" descripcion={resumen(resultado, operacion).texto} ancho="md" bind:abierto={() => true, (x) => !x && oncerrar()}>
  <div class="flex flex-col gap-5">
    {#each omitidasPorMotivo(resultado, operacion) as g (g.motivo)}
      <section class="flex flex-col gap-2">
        <p class="rounded-md px-3 py-2 text-sm {g.motivo === 'asientos' ? 'bg-ambar-suave' : 'bg-realce'}">{g.texto}</p>
        <ul class="flex flex-col divide-y divide-linea text-sm">
          {#each g.salidas as s (s.id ?? s.fecha)}
            <li class="py-1.5">
              <span class="font-medium">{fechaMedia(s.fecha)}</span>
              <span class="text-tinta-2">{s.ruta}{s.bus ? `, bus ${s.bus}` : ''}</span>
              {#if s.asientos}<span class="text-ambar">, {s.asientos} {s.asientos === 1 ? 'asiento' : 'asientos'}</span>{/if}
              {#if s.choque}<span class="block text-xs text-tinta-3">Choca con {s.choque.ruta}, {fechaMedia(s.choque.fecha)}</span>{/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
  {#snippet pie()}<Boton variante="principal" onclick={oncerrar}>Entendido</Boton>{/snippet}
</Dialogo>
