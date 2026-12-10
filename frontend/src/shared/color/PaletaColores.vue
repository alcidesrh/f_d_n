<!--
  Muestras de las rampas de la paleta (`core/color/rampas.ts`) para elegir una:
  el valor es el nombre de la rampa (`blue`), el del escalar `Color`. `paso`
  es la intensidad de las muestras (por defecto `PASO_MUESTRA`). Teclado:
  flechas, Inicio y Fin recorren las muestras; Enter o Espacio elige.
-->
<template>
  <div class="paleta flex flex-col gap-2">
    <div ref="grilla" class="paleta__grilla" role="radiogroup" :aria-label="ariaLabel" @keydown="navegar">
      <button
        v-for="(rampa, i) in RAMPAS"
        :key="rampa.valor"
        type="button"
        role="radio"
        class="paleta__muestra"
        :class="{ 'is-elegida': rampa.valor === modelValue }"
        :style="{ '--muestra': tono(rampa.valor, pasoMuestra(paso)) }"
        :data-color="rampa.valor"
        :aria-checked="rampa.valor === modelValue"
        :aria-label="rampa.etiqueta"
        :title="rampa.etiqueta"
        :tabindex="i === enFoco ? 0 : -1"
        @click="elegir(rampa.valor)"
        @focus="enFoco = i"
        @mouseenter="apuntada = rampa.etiqueta"
        @mouseleave="apuntada = null"
      >
        <icon v-if="rampa.valor === modelValue" name="check" sm color="text-inherit" />
      </button>
    </div>
    <span class="text-sm text-muted-color" aria-live="polite">{{ apuntada ?? etiquetaElegida ?? "Sin color" }}</span>
  </div>
</template>

<script setup lang="ts">
import { PASO_MUESTRA, RAMPAS, etiquetaRampa, pasoMuestra, tono } from "@/core/color/rampas";

const props = withDefaults(defineProps<{ modelValue?: string | null; autofocus?: boolean; ariaLabel?: string; paso?: number }>(), {
  modelValue: null,
  ariaLabel: "Color",
  paso: PASO_MUESTRA,
});
const emit = defineEmits<{ "update:modelValue": [valor: string]; select: [valor: string] }>();

const grilla = ref<HTMLElement | null>(null);
const apuntada = ref<string | null>(null);

/** La muestra que recibe el foco con Tab: la elegida o, sin ella, la primera. */
const enFoco = ref(Math.max(0, RAMPAS.findIndex((r) => r.valor === props.modelValue)));
const etiquetaElegida = computed(() => (props.modelValue ? etiquetaRampa(props.modelValue) : null));

watch(
  () => props.modelValue,
  (valor) => {
    const i = RAMPAS.findIndex((r) => r.valor === valor);
    if (i >= 0) enFoco.value = i;
  },
);

function elegir(valor: string) {
  emit("update:modelValue", valor);
  emit("select", valor);
}

function enfocar(i: number) {
  enFoco.value = (i + RAMPAS.length) % RAMPAS.length;
  grilla.value?.querySelectorAll<HTMLButtonElement>("button")[enFoco.value]?.focus();
}

function navegar(evento: KeyboardEvent) {
  const pasos: Record<string, number> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 };
  if (evento.key in pasos) enfocar(enFoco.value + pasos[evento.key]!);
  else if (evento.key === "Home") enfocar(0);
  else if (evento.key === "End") enfocar(RAMPAS.length - 1);
  else return;
  evento.preventDefault();
}

onMounted(() => {
  if (props.autofocus) nextTick(() => enfocar(enFoco.value));
});
</script>

<style scoped>
.paleta__grilla {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(2.25rem, 1fr));
  gap: 0.5rem;
}
/* Con el dedo, cada muestra mide al menos el área táctil mínima. */
@media (pointer: coarse) {
  .paleta__grilla {
    grid-template-columns: repeat(auto-fill, minmax(var(--tap-min), 1fr));
  }
}
.paleta__muestra {
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  border-radius: 9999px;
  border: 1px solid color-mix(in srgb, var(--muestra) 70%, var(--p-surface-950));
  background: var(--muestra);
  /* Marca blanca fija en cualquier paso y modo, con sombra para los tonos claros. */
  color: #fff;
  transition: transform var(--transition) ease;
}
.paleta__muestra > * {
  filter: drop-shadow(0 0 1px rgb(0 0 0 / 0.7));
}
.paleta__muestra:hover {
  transform: scale(1.08);
}
.paleta__muestra:focus-visible,
.paleta__muestra.is-elegida {
  outline: 2px solid var(--p-primary-color);
  outline-offset: 2px;
}
</style>
