<!--
  Todas las paradas del bus con su hora, plegadas en el panel de la salida abierta:
  en la lista, la línea del recorrido solo nombra las que caben (en un teléfono,
  pocas). Lo del viaje del cliente resaltado y dónde sube y baja, señalado.
-->
<template>
  <details v-if="paradas.length > 2" class="paradas">
    <summary>
      <icon name="route" size="1.05rem" class="text-marca-700" />
      {{ t("salidas.recorrido", { n: paradas.length }) }}
      <icon name="chevron-down" size="1.1rem" class="flecha ml-auto text-muted-color" />
    </summary>
    <ol>
      <li
        v-for="(p, i) in paradas"
        :key="`${p.id}-${i}`"
        :class="[`parada--${papeles[i]}`, { 'parada--sube': i === sube && i > 0, 'parada--baja': i === baja && i < paradas.length - 1 }]"
      >
        <span class="hora">
          <template v-if="horas[i]"
            >{{ horas[i]!.aprox ? "≈" : "" }}{{ horas[i]!.hora }} {{ horas[i]!.periodo
            }}<sup v-if="horas[i]!.dias">{{ horas[i]!.dias > 0 ? "+" : "−" }}{{ Math.abs(horas[i]!.dias) }}</sup></template
          >
          <template v-else>—</template>
        </span>
        <span class="marca" aria-hidden="true" />
        <span class="nombre">
          {{ p.nombre }}
          <span v-if="i === sube" class="aviso">{{ t("salidas.subeAqui") }}</span>
          <span v-else-if="i === baja" class="aviso">{{ t("salidas.bajaAqui") }}</span>
        </span>
      </li>
    </ol>
  </details>
</template>

<script setup lang="ts">
import { computed } from "vue";
import { useI18n } from "vue-i18n";
import { REGION, type Idioma } from "@/i18n";
import { horaDeParada, papel } from "@/recorrido";
import type { Salida } from "@/tipos";

const props = defineProps<{ s: Salida }>();
const { t, locale } = useI18n();

const paradas = computed(() => props.s.recorrido ?? []);
const sube = computed(() => props.s.sube ?? 0);
const baja = computed(() => props.s.baja ?? paradas.value.length - 1);
const papeles = computed(() => paradas.value.map((_, i) => papel(i, sube.value, baja.value, paradas.value.length - 1)));
const horas = computed(() => {
  const base = paradas.value[sube.value]?.hora ?? null;
  return paradas.value.map((p) => horaDeParada(p, base, REGION[locale.value as Idioma]));
});
</script>

<style scoped>
.paradas {
  border: 1px solid var(--p-surface-200);
  border-radius: 0.75rem;
  background: var(--p-surface-0);
}
summary {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 0.75rem;
  font-size: 0.875rem;
  font-weight: 600;
  cursor: pointer;
  list-style: none;
}
summary::-webkit-details-marker {
  display: none;
}
summary:focus-visible {
  outline: 2px solid var(--color-acento-500);
  outline-offset: 2px;
  border-radius: 0.75rem;
}
.flecha {
  transition: transform 0.2s;
}
[open] .flecha {
  transform: rotate(180deg);
}
ol {
  margin: 0;
  padding: 0 0.75rem 0.75rem;
  list-style: none;
}
/* Hora, la marca sobre la línea vertical del recorrido y el nombre. */
li {
  display: grid;
  grid-template-columns: 5.25rem 1.25rem minmax(0, 1fr);
  align-items: center;
  min-height: 1.75rem;
  font-size: 0.8125rem;
  color: var(--p-slate-700);
}
.hora {
  padding-right: 0.5rem;
  text-align: right;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--p-slate-500);
}
.hora sup {
  font-weight: 700;
  color: var(--color-acento-700);
}
.marca {
  position: relative;
  align-self: stretch;
}
/* El tramo de línea de cada parada, y su punto encima. */
.marca::before {
  content: "";
  position: absolute;
  top: 0;
  bottom: 0;
  left: 50%;
  width: 3px;
  margin-left: -1.5px;
  background: var(--color-marca-700);
}
li:first-child .marca::before {
  top: 50%;
}
li:last-child .marca::before {
  bottom: 50%;
}
.marca::after {
  content: "";
  position: absolute;
  top: 50%;
  left: 50%;
  width: 0.5625rem;
  height: 0.5625rem;
  border: 2px solid var(--color-marca-700);
  border-radius: 999px;
  background: #fff;
  transform: translate(-50%, -50%);
}
.nombre {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.125rem 0.5rem;
  padding: 0.25rem 0 0.25rem 0.375rem;
}
.aviso {
  border-radius: 999px;
  background: var(--color-marca-50);
  padding: 0 0.5rem;
  font-size: 0.75rem;
  font-weight: 600;
  color: var(--color-marca-800);
}
/* Fuera del viaje del cliente: tenue (la línea también). */
.parada--fuera,
.parada--punta {
  color: var(--p-slate-500);
}
.parada--fuera .marca::before,
.parada--punta .marca::before {
  width: 2px;
  margin-left: -1px;
  background: var(--p-slate-300);
}
.parada--fuera .marca::after,
.parada--punta .marca::after {
  border-color: var(--p-slate-300);
}
/* Donde sube y baja: la línea cambia a la mitad (de afuera al viaje y al revés). */
.parada--sube .marca::before {
  background: linear-gradient(var(--p-slate-300) 50%, var(--color-marca-700) 50%);
}
.parada--baja .marca::before {
  background: linear-gradient(var(--color-marca-700) 50%, var(--p-slate-300) 50%);
}
.parada--cliente {
  font-weight: 600;
  color: var(--p-slate-800);
}
.parada--cliente .hora {
  color: var(--p-slate-800);
}
.parada--cliente .marca::after {
  width: 0.8125rem;
  height: 0.8125rem;
  border-width: 3px;
}
</style>
