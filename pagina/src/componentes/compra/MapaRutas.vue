<!--
  Mapa de rutas del inicio (ADR-055). Sin búsqueda, la red como una sola línea
  discontinua; con origen y destino, solo el tramo del viaje, sus enclaves y las
  opciones que lo hacen (o un aviso si ninguna). Lo liviano vive aquí: el alto
  reservado (la página no salta), cuándo cargar y las opciones. MapLibre y el
  mapa base van en `MapaRutasLienzo`, un chunk que solo se pide cuando el mapa
  se acerca a la pantalla y el navegador está libre; con «ahorro de datos»,
  hasta que el cliente lo pide. No se prerenderiza.
-->
<template>
  <div v-if="!fallo" class="flex flex-col gap-2">
    <div
      ref="caja"
      class="mapa-rutas relative overflow-hidden rounded-xl border border-surface-200"
      :class="{ 'mapa-rutas--viaje': hayViaje }"
      role="region"
      :aria-label="t('mapa.titulo')"
    >
      <MapaRutasLienzo
        v-if="lienzo && datos && vistaActual"
        :vista="vistaActual"
        :resaltado="resaltado"
      />
      <Button
        v-else-if="esperaClic"
        type="button"
        severity="secondary"
        class="!absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
        @click="cargar"
      >
        <icon name="route" size="1.1rem" /><span>{{ t("mapa.ver") }}</span>
      </Button>
      <p
        v-if="vistaActual && !vistaActual.sinRutas"
        class="pointer-events-none absolute right-2 top-2 m-0 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-marca-900 shadow-sm"
      >
        {{ titulo }}
      </p>
    </div>

    <Message v-if="vistaActual?.sinRutas" severity="info" size="small" :closable="false">
      {{ t("mapa.sinRutas", { origen: nombre(busqueda.origen), destino: nombre(busqueda.destino) }) }}
    </Message>
    <div
      v-else-if="opciones.length > 1"
      class="flex flex-wrap items-center gap-1.5 text-sm"
    >
      <span class="font-medium text-muted-color">{{ t("mapa.opciones") }}:</span>
      <button
        type="button"
        class="opcion"
        :class="{ 'opcion--activa': resaltado === null }"
        @click="resaltado = null"
      >
        {{ t("mapa.todas") }}
      </button>
      <button
        v-for="o in opciones"
        :key="o.clave"
        type="button"
        class="opcion"
        :class="{ 'opcion--activa': resaltado === o.clave }"
        @click="resaltado = resaltado === o.clave ? null : o.clave"
      >
        <span class="muestra" :style="{ background: o.color }" aria-hidden="true" />
        <template v-if="o.via">{{ t("mapa.via", { via: o.via }) }} · </template>
        {{ t("mapa.paradas", { n: o.paradas }, o.paradas) }}
      </button>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useI18n } from "vue-i18n";
import * as api from "@/api";
import { vista, type DatosMapa } from "@/mapaRutas";
import { useViaje } from "@/viaje";

const MapaRutasLienzo = defineAsyncComponent(() => import("./MapaRutasLienzo.vue"));

const { t } = useI18n();
const busqueda = useViaje().busqueda;

const caja = ref<HTMLElement | null>(null);
const datos = shallowRef<DatosMapa | null>(null);
const lienzo = ref(false);
const esperaClic = ref(false);
const fallo = ref(false);
/** Clave de la opción resaltada; nula = todas. */
const resaltado = ref<string | null>(null);

const vistaActual = computed(() => (datos.value ? vista(datos.value, busqueda.origen, busqueda.destino) : null));
const hayViaje = computed(() => !!busqueda.origen && !!busqueda.destino);
const opciones = computed(() => vistaActual.value?.opciones ?? []);
const titulo = computed(() =>
  busqueda.origen && !busqueda.destino ? t("mapa.desde", { origen: nombre(busqueda.origen) }) : hayViaje.value ? "" : t("mapa.cobertura"),
);

watch(
  () => [busqueda.origen, busqueda.destino],
  () => (resaltado.value = null),
);

function nombre(id: number | null): string {
  return datos.value?.enclaves.find((e) => e.id === id)?.nombre ?? "";
}

let observador: IntersectionObserver | undefined;
let pedido = false;

/** Los datos y el chunk del mapa a la vez (el chunk se pide al montar el lienzo). */
async function cargar() {
  if (pedido) return;
  pedido = true;
  esperaClic.value = false;
  void import("./MapaRutasLienzo.vue");
  try {
    const d = await api.rutas();
    if (!d.rutas.length) return void (fallo.value = true);
    datos.value = d;
    lienzo.value = true;
  } catch {
    fallo.value = true;
  }
}

/** Ahorro de datos del navegador (Chrome/Android): el mapa base son varios cientos de KB. */
function ahorraDatos(): boolean {
  const conexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return !!conexion?.saveData;
}

onMounted(() => {
  if (ahorraDatos()) return void (esperaClic.value = true);
  const enCuantoPueda = () =>
    typeof window.requestIdleCallback === "function" ? window.requestIdleCallback(() => void cargar(), { timeout: 2000 }) : setTimeout(() => void cargar(), 200);
  if (!("IntersectionObserver" in window) || !caja.value) return void enCuantoPueda();
  observador = new IntersectionObserver(
    (entradas) => {
      if (!entradas.some((e) => e.isIntersecting)) return;
      observador?.disconnect();
      enCuantoPueda();
    },
    { rootMargin: "300px" },
  );
  observador.observe(caja.value);
});

onBeforeUnmount(() => observador?.disconnect());
</script>

<style scoped>
/* Alto fijo (sin saltos al cargar) y el color de la tierra del mapa base mientras carga. */
.mapa-rutas {
  height: clamp(15rem, 42dvh, 30rem);
  background: #f2efe9;
  transition: height 0.25s ease;
}
/* Con el viaje elegido, las salidas abajo mandan: el mapa se achica. */
.mapa-rutas--viaje {
  height: clamp(12rem, 28dvh, 18rem);
}
.opcion {
  padding: 0.2rem 0.6rem;
  border: 1px solid var(--p-surface-300);
  border-radius: 999px;
  background: var(--p-surface-0);
  color: var(--p-text-color);
  font: inherit;
  font-size: 0.8125rem;
  cursor: pointer;
}
.opcion {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
}
/* El color de la línea de la opción en el mapa. */
.muestra {
  width: 0.9rem;
  height: 0.25rem;
  border-radius: 999px;
}
/* Sin fondo de color: la muestra de la línea tiene que seguir viéndose. */
.opcion--activa {
  border-color: var(--color-marca-900);
  background: var(--p-surface-100);
  font-weight: 600;
}
</style>
