<script lang="ts">
  /** Un ícono de los que usa la página (`iconos.ts`). Decorativo salvo que lleve `etiqueta`. */
  import { ICONOS, type NombreIcono } from './iconos.ts'

  let { nombre, tam = 20, etiqueta, class: clase = '' }: { nombre: NombreIcono; tam?: number; etiqueta?: string; class?: string } = $props()
</script>

<svg
  class="icono {clase}"
  width={tam}
  height={tam}
  viewBox="0 0 24 24"
  fill="currentColor"
  role={etiqueta ? 'img' : undefined}
  aria-label={etiqueta}
  aria-hidden={etiqueta ? undefined : 'true'}>{@html ICONOS[nombre]}</svg>
