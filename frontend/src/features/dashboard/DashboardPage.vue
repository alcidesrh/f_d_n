<!--
  Tablero de gestión (portada): primero, cómo se reparte lo vendido (con su
  propio día o rango, `DistribucionVentas`); debajo, en un mismo marco, el
  periodo, la empresa y actualizar, que mandan sobre los paneles de abajo (sin
  borde propio): de dos en dos, el mapa de demanda y el rendimiento por ruta,
  la operación de hoy y la cobertura de agencias. Datos de `GET /api/tablero` (permiso `reporte.ventas`; un usuario con
  empresa solo ve la suya). Se actualiza solo cada 5 minutos mientras la
  pestaña está visible. Sin el permiso, muestra accesos directos. Arriba, los
  videos sobre el nuevo sistema para todos menos los administradores del sistema.
-->
<template>
  <div class="tablero @container flex flex-col gap-4">
    <VideosTutoriales v-if="!acceso.sistema" />

    <div v-if="sinPermiso" class="flex flex-col gap-3">
      <div class="accesos">
        <RouterLink v-for="a in accesos" :key="a.ruta" :to="a.ruta" class="acceso">
          <icon :name="a.icono" lg class="text-primary" />
          <span class="font-medium">{{ a.nombre }}</span>
        </RouterLink>
      </div>
    </div>

    <template v-else>
      <DistribucionVentas />
      <div class="zona flex flex-col gap-4">
        <header class="flex flex-wrap items-center justify-end gap-2">
          <Select v-if="datos && !datos.alcance.fija && datos.empresas.length > 1" v-model="empresa" :options="datos.empresas" option-label="nombre" option-value="id" show-clear placeholder="Todas las empresas" size="small" class="w-full @md:w-52" aria-label="Empresa" />
          <SelectButton v-model="dias" :options="PERIODOS" option-label="etiqueta" option-value="dias" :allow-empty="false" size="small" aria-label="Periodo" />
          <Button severity="secondary" text size="small" :loading="cargando" aria-label="Actualizar" v-tooltip.left="'Actualizar'" @click="cargar()">
            <template #icon><icon name="refresh" /></template>
          </Button>
        </header>
        <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>

        <template v-if="datos">
          <div class="fila-1-1">
            <div class="relleno">
              <TableroPanel sin-borde titulo="Demanda por día y hora" icono="grid-on-outline" subtitulo="Ocupación media según la hora de salida" ayuda="Mira al menos las últimas 4 semanas. Mover salidas de las franjas claras a las oscuras sube la ocupación sin sumar buses.">
                <MapaDemanda :demanda="datos.demanda" />
              </TableroPanel>
            </div>
            <div class="relleno">
              <TableroPanel sin-borde titulo="Rendimiento por ruta" icono="route-outline" subtitulo="Salidas que ya salieron en el periodo" :ayuda="`Saturada: ocupación de ${porciento(OCUPACION_SATURADA)} o más (sumar frecuencia o un bus más grande). Baja: menos de ${porciento(OCUPACION_BAJA)} (sobran salidas o hay que promoverla). Se juzga con 3 salidas o más.`">
                <RendimientoRutas :rutas="datos.rutas" />
              </TableroPanel>
            </div>
            <div class="relleno">
              <TableroPanel sin-borde titulo="Operación de hoy" icono="today-outline" :subtitulo="`${datos.operacionHoy.total} salidas programadas para hoy`">
                <OperacionHoy :operacion="datos.operacionHoy" />
              </TableroPanel>
            </div>
            <div class="relleno">
              <TableroPanel sin-borde titulo="Saldo de agencias" icono="account-balance-wallet-outline" subtitulo="Días de venta que cubre el saldo" ayuda="Saldo disponible dividido entre lo que la agencia vendió por día la última semana.">
                <CoberturaAgencias :agencias="datos.agencias" />
              </TableroPanel>
            </div>
          </div>

          <!-- <div class="fila-1-1">
            <div class="relleno">
              <TableroPanel sin-borde titulo="Operación de hoy" icono="today-outline" :subtitulo="`${datos.operacionHoy.total} salidas programadas para hoy`">
                <OperacionHoy :operacion="datos.operacionHoy" />
              </TableroPanel>
            </div>
            <div class="relleno">
              <TableroPanel sin-borde titulo="Saldo de agencias" icono="account-balance-wallet-outline" subtitulo="Días de venta que cubre el saldo" ayuda="Saldo disponible dividido entre lo que la agencia vendió por día la última semana.">
                <CoberturaAgencias :agencias="datos.agencias" />
              </TableroPanel>
            </div>
          </div> -->
        </template>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { claveDeUsuario } from "@/core/auth/alcanceSesion";
import { HttpError } from "@/core/http";
import { fetchTablero } from "@/core/tablero/api";
import { OCUPACION_BAJA, OCUPACION_SATURADA, porciento } from "@/core/tablero/formato";
import type { DiasTablero, Tablero } from "@/core/tablero/types";
import CoberturaAgencias from "./componentes/CoberturaAgencias.vue";
import DistribucionVentas from "./componentes/DistribucionVentas.vue";
import { useAccesoStore } from "@/core/acceso/store";
import MapaDemanda from "./componentes/MapaDemanda.vue";
import OperacionHoy from "./componentes/OperacionHoy.vue";
import RendimientoRutas from "./componentes/RendimientoRutas.vue";
import TableroPanel from "./componentes/TableroPanel.vue";
import VideosTutoriales from "./componentes/VideosTutoriales.vue";

const PERIODOS: { dias: DiasTablero; etiqueta: string }[] = [
  { dias: 1, etiqueta: "Hoy" },
  { dias: 7, etiqueta: "7 días" },
  { dias: 30, etiqueta: "30 días" },
  { dias: 90, etiqueta: "90 días" },
];
const ACCESOS = [
  { ruta: "/venta", nombre: "Vender boletos", icono: "point-of-sale" },
  { ruta: "/boletos", nombre: "Boletos", icono: "confirmation-number-outline" },
  { ruta: "/salidas", nombre: "Salidas", icono: "directions-bus-outline" },
  { ruta: "/salidas/chequeo", nombre: "Chequeo", icono: "fact-check-outline" },
  { ruta: "/seguimiento", nombre: "Seguimiento", icono: "map-outline" },
  { ruta: "/chat", nombre: "Chat", icono: "chat-outline" },
];
/** Solo las pantallas que el usuario puede abrir (ADR-039). */
const acceso = useAccesoStore();
const router = useRouter();
const accesos = computed(() => ACCESOS.filter((a) => acceso.puedeEntrar(router.resolve(a.ruta))));
const ACTUALIZAR_MS = 5 * 60_000;
const PREFERENCIAS = "tablero.preferencias";

/** Periodo y empresa elegidos, recordados en este navegador (si el almacenamiento falla, se arranca con 7 días). */
function leerPreferencias(): { dias: DiasTablero; empresa: number | null } {
  try {
    const p = JSON.parse(localStorage.getItem(claveDeUsuario(PREFERENCIAS)) ?? "{}") as { dias?: number; empresa?: number | null };
    return { dias: PERIODOS.some((x) => x.dias === p.dias) ? (p.dias as DiasTablero) : 7, empresa: typeof p.empresa === "number" ? p.empresa : null };
  } catch {
    return { dias: 7, empresa: null };
  }
}

const inicial = leerPreferencias();
const dias = ref<DiasTablero>(inicial.dias);
const empresa = ref<number | null>(inicial.empresa);
const datos = shallowRef<Tablero | null>(null);
const cargando = ref(false);
const error = ref("");
const sinPermiso = ref(false);

let pedido = 0;
async function cargar(silencioso = false) {
  const n = ++pedido;
  cargando.value = true;
  if (!silencioso) error.value = "";
  try {
    const r = await fetchTablero(dias.value, empresa.value, silencioso);
    if (n !== pedido) return;
    datos.value = r;
    error.value = "";
  } catch (e) {
    if (n !== pedido) return;
    if (e instanceof HttpError && e.status === 403) sinPermiso.value = true;
    else if (!silencioso || !datos.value) error.value = e instanceof Error && e.message ? `No se pudo cargar el tablero: ${e.message}` : "No se pudo cargar el tablero.";
  } finally {
    if (n === pedido) cargando.value = false;
  }
}

watch([dias, empresa], () => {
  try {
    localStorage.setItem(claveDeUsuario(PREFERENCIAS), JSON.stringify({ dias: dias.value, empresa: empresa.value }));
  } catch {
    /* sin almacenamiento: solo no se recuerda */
  }
  void cargar();
});

let temporizador: ReturnType<typeof setInterval> | undefined;
function alVolver() {
  if (document.visibilityState === "visible" && datos.value && Date.now() - new Date(datos.value.generado).getTime() > ACTUALIZAR_MS) void cargar(true);
}
onMounted(() => {
  void cargar();
  temporizador = setInterval(() => document.visibilityState === "visible" && !sinPermiso.value && void cargar(true), ACTUALIZAR_MS);
  document.addEventListener("visibilitychange", alVolver);
});
onBeforeUnmount(() => {
  clearInterval(temporizador);
  document.removeEventListener("visibilitychange", alVolver);
});
</script>

<style scoped>
/*
 * Colores de las gráficas (paleta validada para daltonismo, claro y oscuro):
 * una escala de un tono para la ocupación; los estados reservados para
 * alertas (siempre con ícono y texto).
 */

.tablero {
  /* Escala de la ocupación sobre el primario: la rampa ya se invierte en oscuro. */
  --secuencial-min: color-mix(in oklab, var(--p-primary-500) 12%, var(--p-surface-100));
  --secuencial-max: var(--p-primary-800);
  --estado-bueno: #0ca30c;
  --estado-alerta: #fab219;
  --estado-serio: #ec835a;
  --estado-critico: #d03b3b;
  --estado-info: light-dark(#2a78d6, #3987e5);
  --estado-generico: var(--p-emerald-500);
  /* Distribución de la venta: un color por puesto en todas las vistas (la
     mayor siempre --cat-1…, `DonaPorciones`); la cola agrupada ("Otros"), en
     gris. El porcentaje sobre cada cuña va en blanco o casi negro según la
     luminancia de su fondo (--cat-N-tinta). */
  --cat-1: light-dark(#2a78d6, #3987e5);
  --cat-2: light-dark(#eb6834, #d95926);
  --cat-3: light-dark(#1baf7a, #199e70);
  --cat-4: light-dark(#eda100, #c98500);
  --cat-5: light-dark(#e87ba4, #d55181);
  --cat-6: #008300;
  --cat-1-tinta: light-dark(#ffffff, #0b0b0b);
  --cat-2-tinta: #0b0b0b;
  --cat-3-tinta: #0b0b0b;
  --cat-4-tinta: #0b0b0b;
  --cat-5-tinta: #0b0b0b;
  --cat-6-tinta: #ffffff;
  --dona-otros: var(--p-surface-300);
}
/* El mismo marco que `TableroPanel` (`.tablero-panel`): el filtro y los paneles `sin-borde` van dentro. */
.zona {
  background: var(--p-content-background);
  border: 1px solid var(--p-content-border-color);
  border-radius: var(--p-content-border-radius, 0.75rem);
  padding: 1rem;
  min-width: 0;
}
.fila-1-1 {
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 2rem;
  rule-style: dashed;
  rule-width: 2px;
  rule-color: var(--p-surface-300);
}
/* Aire de cada panel `sinBorde`: sin él, su contenido queda pegado al marco y a los vecinos. */
.relleno {
  padding: 1.25rem;
  min-width: 0;
}

.accesos {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}
.acceso {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.5rem;
  padding: 1.25rem 0.75rem;
  border-radius: var(--p-content-border-radius, 0.75rem);
  border: 1px solid var(--p-content-border-color);
  background: var(--p-content-background);
  color: inherit;
  text-decoration: none;
}
.acceso:hover {
  border-color: var(--p-primary-color);
}
@container (min-width: 40rem) {
  .accesos {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
}
@container (min-width: 56rem) {
  .fila-1-1 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 3rem;
  }
}
</style>
