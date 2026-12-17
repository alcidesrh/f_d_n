<script lang="ts">
  /**
   * Estación y empresa de un reporte. Las que el usuario tiene asignadas
   * quedan fijas: el backend no deja pedir otras.
   */
  import type { Alcance, Estacion, Opcion } from '#lib/dominio/reporte/tipos.ts'
  import Campo from '#lib/ui/Campo.svelte'
  import { seleccion } from '#lib/ui/estilos.ts'
  import EstacionSelect from '#lib/venta/EstacionSelect.svelte'

  let {
    id,
    estaciones = [],
    empresas = [],
    alcance = { estacion: null, empresa: null },
    estacion,
    empresa,
    etiquetaEstacion = 'Estación',
    conEstacion = true,
    conEmpresa = true,
    onestacion,
    onempresa,
  }: {
    id: string
    estaciones?: Estacion[]
    empresas?: Opcion[]
    alcance?: Alcance
    estacion: number | null
    empresa: number | null
    etiquetaEstacion?: string
    conEstacion?: boolean
    conEmpresa?: boolean
    onestacion: (id: number | null) => void
    onempresa: (id: number | null) => void
  } = $props()

  const propio = $derived(estaciones.find((e) => e.id === alcance.estacion)?.departamento ?? null)
  const FIJA = 'Asignada a tu usuario.'
</script>

{#if conEstacion}
  <Campo etiqueta={etiquetaEstacion} para="{id}-estacion" ayuda={alcance.estacion ? FIJA : undefined}>
    <EstacionSelect id="{id}-estacion" valor={estacion} {estaciones} {propio} vacio="Todas las estaciones" deshabilitado={!!alcance.estacion} oncambio={onestacion} />
  </Campo>
{/if}
{#if conEmpresa}
  <Campo etiqueta="Empresa" para="{id}-empresa" ayuda={alcance.empresa ? FIJA : undefined}>
    <select id="{id}-empresa" class={seleccion} disabled={!!alcance.empresa} value={empresa ?? ''} onchange={(e) => onempresa(e.currentTarget.value ? Number(e.currentTarget.value) : null)}>
      <option value="">Todas las empresas</option>
      {#each empresas as e (e.id)}<option value={e.id}>{e.nombre}</option>{/each}
    </select>
  </Campo>
{/if}
