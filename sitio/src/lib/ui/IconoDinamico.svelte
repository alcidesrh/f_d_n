<script lang="ts" module>
  import grupos from 'virtual:iconos'
  import { cargadorIconos } from '#lib/dominio/iconos.ts'

  /** Una sola carga por grupo para toda la página. */
  const buscar = cargadorIconos(grupos)
</script>

<script lang="ts">
  /**
   * Un ícono elegido en la administración (el de un enclave): su dibujo se pide
   * al usarlo. Mientras llega (o si no existe) ocupa su lugar vacío.
   */
  let { nombre, tam = 20, class: clase = '' }: { nombre: string; tam?: number; class?: string } = $props()

  let cuerpo = $state<string | null>(null)

  $effect(() => {
    let vigente = true
    cuerpo = null
    buscar(nombre)
      .then((c) => {
        if (vigente) cuerpo = c
      })
      .catch(() => undefined)
    return () => {
      vigente = false
    }
  })
</script>

<svg class="icono {clase}" width={tam} height={tam} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">{@html cuerpo ?? ''}</svg>
