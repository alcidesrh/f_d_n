<!-- Tarjeta de una sección del tablero: título, qué responde y cómo se calcula (ayuda), acciones y contenido. `sinBorde`: sin tarjeta, para ir dentro de un contenedor que ya la tiene. -->
<template>
  <section class="p-1.5 md:p-12 lg:p-12 tablero-panel" :class="{ 'sin-borde': sinBorde }" :aria-label="titulo">
    <header class="flex items-start gap-2">
      <div class="min-w-0 flex-1">
        <h2 class="flex items-center gap-1.5 text-sm font-semibold text-color">
          <icon v-if="icono" :name="icono" class="text-muted-color" />
          <span class="truncate">{{ titulo }}</span>
          <button v-if="ayuda" v-tooltip.top="ayuda" type="button" class="ayuda tap-target" :aria-label="`Cómo se calcula: ${titulo}`">
            <icon name="info-outline" />
          </button>
        </h2>
        <p v-if="subtitulo" class="mt-0.5 text-xs text-muted-color">{{ subtitulo }}</p>
      </div>
      <slot name="acciones" />
    </header>
    <slot />
  </section>
</template>

<script setup lang="ts">
defineProps<{ titulo: string; subtitulo?: string; ayuda?: string; icono?: string; sinBorde?: boolean }>();
</script>

<style scoped>
.tablero-panel {
  background: var(--p-content-background);
  /*border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius, 0.75rem);*/
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  min-width: 0;
  /* Fuera de pantalla no se dibuja ni se recalcula: abrir o plegar un sidebar
     cambia el ancho del tablero en cada fotograma y solo paga lo visible.
     El alto estimado solo vale hasta el primer render (luego recuerda el real). */
  content-visibility: auto;
  contain-intrinsic-size: auto 20rem;
}
.tablero > .tablero-panel {
  box-shadow: 0px 2px 28px var(--p-surface-200);
}
.tablero-panel.sin-borde {
  background: none;
  border: 0;
  border-radius: 0;
  padding: 0;
}
.ayuda {
  display: inline-flex;
  align-items: center;
  color: var(--p-text-muted-color);
  background: none;
  border: 0;
  padding: 0;
  cursor: help;
  font-size: 0.9rem;
}
</style>
