<script lang="ts">
  /**
   * Ícono de Material Symbols (fuente variable). Acepta los nombres que guarda
   * el backend en los menús: `home` relleno, `home-outline` de contorno.
   * El estilo (`.icono`) está en app.css: tamaño, peso, grado y tamaño
   * óptico siguen a Apariencia → Íconos, así que carga la fuente con todos
   * los ejes.
   */
  import '@fontsource-variable/material-symbols-outlined/full.css'

  let { nombre, tam = 20, class: clase = '' }: { nombre: string; tam?: number; class?: string } = $props()

  const CONTORNO = /-outline(-rounded|-sharp)?$/
  const base = $derived(nombre.replace(/^material-symbols:/, ''))
  const relleno = $derived(CONTORNO.test(base) ? 0 : 1)
  const glifo = $derived(base.replace(CONTORNO, '').replace(/-(rounded|sharp)$/, '').replace(/-/g, '_'))
</script>

<span
  aria-hidden="true"
  class="icono {clase}"
  style:--icono-tam="{tam}px"
  style:--icono-px={tam}
  style:--icono-relleno={relleno}>{glifo}</span>
