<!--
  Mapa de rutas del inicio (ADR-055). Sin búsqueda, las rutas con salidas en lo
  que queda del día una por una (o, si ya no hay, la red como una sola línea
  discontinua); con origen, una por una las que salen de ahí; con
  origen y destino, la trayectoria del viaje una vez y sus paradas (o un aviso si
  ninguna ruta los une). Lo liviano vive aquí: el alto reservado (la página no
  salta) y cuándo cargar. MapLibre y el mapa base van en `MapaRutasLienzo`, un
  chunk que solo se pide cuando el mapa se acerca a la pantalla y el navegador
  está libre; con «ahorro de datos», hasta que el cliente lo pide. No se
  prerenderiza.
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
        v-if="vistaActual && titulo"
        data-obstaculo
        class="pointer-events-none absolute right-2 top-2 m-0 rounded-md bg-white/90 px-2 py-1 text-xs font-medium text-marca-900 shadow-sm"
      >
        {{ titulo }}
      </p>
    </div>

    <Message
      v-if="vistaActual?.sinRutas"
      severity="info"
      size="small"
      :closable="false"
    >
      {{
        t("mapa.sinRutas", {
          origen: nombre(busqueda.origen),
          destino: nombre(busqueda.destino),
        })
      }}
    </Message>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  onBeforeUnmount,
  onMounted,
  ref,
  shallowRef,
} from "vue";
import { useI18n } from "vue-i18n";
import * as api from "@/api";
import { vista, type DatosMapa } from "@/mapaRutas";
import { useViaje } from "@/viaje";

const MapaRutasLienzo = defineAsyncComponent(
  () => import("./MapaRutasLienzo.vue"),
);

const { t } = useI18n();
const busqueda = useViaje().busqueda;

const caja = ref<HTMLElement | null>(null);
const datos = shallowRef<DatosMapa | null>(null);
const lienzo = ref(false);
const esperaClic = ref(false);
const fallo = ref(false);

const vistaActual = computed(() =>
  datos.value ? vista(datos.value, busqueda.origen, busqueda.destino) : null,
);
const hayViaje = computed(() => !!busqueda.origen && !!busqueda.destino);
/** Qué muestra el mapa (con el viaje elegido lo dice la lista de salidas). */
const titulo = computed(() => {
  if (hayViaje.value) return "";
  if (busqueda.origen)
    return t("mapa.desde", { origen: nombre(busqueda.origen) });
  return vistaActual.value?.hoy ? t("mapa.hoy") : t("mapa.cobertura");
});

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
  const conexion = (
    navigator as Navigator & { connection?: { saveData?: boolean } }
  ).connection;
  return !!conexion?.saveData;
}

onMounted(() => {
  if (ahorraDatos()) return void (esperaClic.value = true);
  const enCuantoPueda = () =>
    typeof window.requestIdleCallback === "function"
      ? window.requestIdleCallback(() => void cargar(), { timeout: 2000 })
      : setTimeout(() => void cargar(), 200);
  if (!("IntersectionObserver" in window) || !caja.value)
    return void enCuantoPueda();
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
</style>
