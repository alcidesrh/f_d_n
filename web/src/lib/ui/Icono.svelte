<script lang="ts">
  /**
   * Ícono de Material Symbols (fuente variable). Acepta los nombres que guarda
   * el backend en los menús: `home` relleno, `home-outline` de contorno.
   */
  import '@fontsource-variable/material-symbols-outlined/fill.css'

  let { nombre, tam = 20, class: clase = '' }: { nombre: string; tam?: number; class?: string } = $props()

  const CONTORNO = /-outline(-rounded|-sharp)?$/
  const base = $derived(nombre.replace(/^material-symbols:/, ''))
  const relleno = $derived(CONTORNO.test(base) ? 0 : 1)
  const glifo = $derived(base.replace(CONTORNO, '').replace(/-(rounded|sharp)$/, '').replace(/-/g, '_'))
</script>

<span
  aria-hidden="true"
  class="icono {clase}"
  style:font-size="{tam}px"
  style:width="{tam}px"
  style:height="{tam}px"
  style:font-variation-settings="'FILL' {relleno}">{glifo}</span>

<style>
  .icono {
    display: inline-block;
    flex: none;
    overflow: hidden;
    font-family: 'Material Symbols Outlined Variable';
    font-weight: normal;
    font-style: normal;
    line-height: 1;
    letter-spacing: normal;
    text-transform: none;
    white-space: nowrap;
    direction: ltr;
    font-feature-settings: 'liga';
    -webkit-font-smoothing: antialiased;
    user-select: none;
  }
</style>
