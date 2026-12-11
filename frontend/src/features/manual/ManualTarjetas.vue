<!--
  Lo que cuelga de un tema (o la raíz, en la portada) como tarjetas: ícono,
  título, resumen y, si es un tema, cuántos tutoriales tiene dentro.
-->
<template>
  <div class="tarjetas">
    <RouterLink
      v-for="n in nodos"
      :key="n.entrada.id"
      :to="{ name: 'manual', params: { id: n.entrada.id } }"
      class="tarjeta"
    >
      <span class="icono"><icon :name="iconoDe(n.entrada)" lg /></span>
      <span class="min-w-0 flex-1">
        <span class="flex items-center gap-2">
          <span class="truncate font-medium">{{ n.entrada.titulo }}</span>
          <Tag v-if="!n.entrada.visible" value="Borrador" severity="warn" />
        </span>
        <span v-if="n.entrada.resumen" class="resumen">{{ n.entrada.resumen }}</span>
        <span class="mt-1 block text-xs text-muted-color">{{ pie(n) }}</span>
      </span>
      <icon name="chevron-right" class="text-muted-color" />
    </RouterLink>
  </div>
</template>

<script setup lang="ts">
import { iconoDe, recorrer } from '@/core/manual/reglas'
import type { NodoManual } from '@/core/manual/tipos'

defineProps<{ nodos: NodoManual[] }>()

function pie(n: NodoManual): string {
  if (n.entrada.tipo === 'tutorial') return 'Tutorial'
  const tutoriales = recorrer(n.hijos).filter((h) => h.entrada.tipo === 'tutorial').length
  return tutoriales === 1 ? '1 tutorial' : `${tutoriales} tutoriales`
}
</script>

<style scoped>
.tarjetas {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 0.75rem;
}
@container (min-width: 40rem) {
  .tarjetas {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
.tarjeta {
  display: flex;
  align-items: center;
  gap: 0.85rem;
  padding: 0.9rem 1rem;
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius);
  background: var(--p-content-background);
  color: inherit;
  text-decoration: none;
}
.tarjeta:hover {
  border-color: var(--p-primary-color);
}
.icono {
  display: grid;
  place-items: center;
  flex-shrink: 0;
  width: 2.75rem;
  height: 2.75rem;
  border-radius: var(--p-border-radius-md);
  background: var(--p-highlight-background);
  color: var(--p-primary-color);
}
.resumen {
  display: -webkit-box;
  overflow: hidden;
  font-size: 0.875rem;
  color: var(--p-text-muted-color);
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
</style>
