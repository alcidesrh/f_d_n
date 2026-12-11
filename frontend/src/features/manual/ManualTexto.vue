<!--
  Texto de un bloque del manual (`partirTexto`): párrafos, viñetas y pasos,
  con negrita y enlaces a otra entrada o a una página de fuera. Se pinta
  pieza a pieza como texto: nunca como HTML.
-->
<template>
  <div class="manual-texto">
    <template v-for="(p, i) in parrafos" :key="i">
      <p v-if="p.tipo === 'parrafo'"><ManualPiezas :piezas="p.piezas" /></p>
      <component :is="p.tipo === 'pasos' ? 'ol' : 'ul'" v-else>
        <li v-for="(item, j) in p.items" :key="j"><ManualPiezas :piezas="item" /></li>
      </component>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, defineComponent, h, type PropType } from 'vue'
import { RouterLink } from 'vue-router'
import { partirTexto, type Pieza } from '@/core/manual/reglas'

const props = defineProps<{ texto: string }>()

const parrafos = computed(() => partirTexto(props.texto))

const ManualPiezas = defineComponent({
  props: { piezas: { type: Array as PropType<Pieza[]>, required: true } },
  setup(p) {
    return () =>
      p.piezas.map((pieza) => {
        if (pieza.negrita) return h('strong', pieza.texto)
        if (pieza.enlace && 'manual' in pieza.enlace)
          return h(
            RouterLink,
            { to: { name: 'manual', params: { id: pieza.enlace.manual } }, class: 'manual-enlace' },
            () => pieza.texto,
          )
        if (pieza.enlace)
          return h(
            'a',
            {
              href: pieza.enlace.url,
              target: '_blank',
              rel: 'noopener noreferrer',
              class: 'manual-enlace',
            },
            pieza.texto,
          )
        return pieza.texto
      })
  },
})
</script>

<style scoped>
.manual-texto {
  display: grid;
  gap: 0.75rem;
  line-height: 1.65;
}
p {
  margin: 0;
  white-space: pre-line;
}
ul,
ol {
  display: grid;
  gap: 0.35rem;
  margin: 0;
  padding-left: 1.4rem;
}
ul {
  list-style: disc;
}
ol {
  list-style: decimal;
}
li::marker {
  color: var(--p-primary-color);
  font-weight: 600;
}
.manual-texto :deep(.manual-enlace) {
  color: var(--p-primary-color);
  text-decoration: underline;
  text-underline-offset: 2px;
}
</style>
