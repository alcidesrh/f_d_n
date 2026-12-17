<!--
  Venta de boletos en taquilla y agencias (ADR-021).

  1. Cliente (buscar o registrar).  2. Fecha, "sube en" y "baja en" →
  salidas (cada una con el tramo que hace el cliente).  3. Salida → croquis
  con la ocupación en vivo de ese tramo (otros vendedores y la página web).  4. Asientos → "Facturar" (o
  "Cortesía"): cobro, certificación de la factura y ticket.

  Lo elegido se conserva al cambiar de salida, fecha o estaciones: se pueden
  sumar asientos de varias salidas. Al cobrar sale una venta por salida, cada
  una con su factura y su ticket.

  Móvil: todo en una columna, el croquis después del viaje (al elegir una
  salida se baja hasta él) y antes del cliente, y con menos aire vertical. Desde que el contenido
  mide 48rem (container query), croquis fijo a la derecha.
-->
<template>
  <div class="venta flex flex-col gap-2 pb-20 md:gap-4 md:pb-0">
    <Message v-if="store.errorCarga" severity="error" :closable="false">
      {{ store.errorCarga }}
      <Button label="Reintentar" size="small" text @click="store.iniciar()" />
    </Message>

    <div class="@container">
      <div ref="grilla" class="grid grid-cols-1 items-start gap-2 md:gap-4 @3xl:grid-cols-[minmax(0,1fr)_20rem] @3xl:grid-rows-[auto_1fr]">
        <!-- Columna principal -->
        <div class="flex min-w-0 flex-col">
          <section v-if="store.reasignacion" class="panel flex flex-col gap-3 reasignacion">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="font-semibold">
                Reasignar
                {{ store.reasignacion.boletos.length === 1 ? "un boleto" : `${store.reasignacion.boletos.length} boletos` }}
              </div>
              <Button label="Cancelar reasignación" severity="secondary" size="small" outlined @click="store.cancelarReasignacion()" />
            </div>
            <ul class="m-0 flex list-none flex-col gap-1.5 p-0">
              <li v-for="p in store.parejas" :key="p.boleto.id" class="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3">
                <span class="min-w-0">
                  <span class="block truncate text-muted-color">{{ fechaHoraCorta(p.boleto.salida.fecha) }} · {{ p.boleto.precio?.texto }}</span>
                  <b>Asiento #{{ p.boleto.asiento.numero }}</b>
                </span>
                <span class="whitespace-nowrap tabular-nums" :class="{ 'text-green-700': p.igual === true, 'text-red-600': p.igual === false }">
                  <template v-if="p.asiento !== null">→ asiento {{ numeroDe(p.asiento) }} · {{ p.precio?.texto ?? "…" }}</template>
                  <template v-else><span class="text-muted-color">→ elija el asiento</span></template>
                </span>
              </li>
            </ul>
            <Message v-if="store.parejas.some((p) => p.igual === false)" severity="warn" :closable="false">El precio del asiento elegido no coincide con el del boleto. Cambie de asiento, el tramo o marque «cobrar el trayecto completo» si así se vendió.</Message>
          </section>

          <section class="panel flex flex-col gap-3">
            <div class="grid grid-cols-2 items-start gap-x-2 gap-y-1.5 md:gap-3 @xl:grid-cols-3">
              <div class="campo filtro col-span-2 @xl:col-span-1">
                <span class="text-sm font-medium">Fecha de salida</span>
                <DatePicker size="small" v-model="store.fecha" date-format="dd/mm/yy" show-icon fluid @update:model-value="store.cargarSalidas()" />
              </div>
              <label class="campo filtro col-span-1">
                <span class="text-sm font-medium">Sube en</span>
                <estacion-select size="small" v-model="store.estacionId" :estaciones="store.contexto?.estaciones ?? []" :propio="store.contexto?.estacion?.departamento" placeholder="Todas" @update:model-value="store.cambiarFiltroEstacion()" />
              </label>
              <label class="campo filtro col-span-1">
                <span class="text-sm font-medium">Baja en</span>
                <estacion-select size="small" v-model="store.destinoId" :estaciones="store.contexto?.estaciones ?? []" show-clear placeholder="Todas" @update:model-value="store.cambiarFiltroEstacion()" />
              </label>
            </div>

            <EmpresasCasillas v-if="store.empresas.length > 1" v-model="store.empresaIds" :empresas="store.empresas" />
            <div class="relative">
              <SalidasLista :salidas="salidasMostradas" :cargando="store.cargandoSalidas" :salida-id="store.salidaId" :puede-crear-tarifa="puedeCrearTarifa" :con-acciones="conAcciones" :etiqueta-dia="etiquetaDia" @dia="moverDia" @elegir="elegirSalida" @crear-tarifa="crearTarifa" @acciones="abrirAcciones" />
              <!-- Flota en el borde entre la cabecera de la tabla y las salidas. -->
              <Button v-if="anteriores.length" :label="verAnteriores ? 'Ocultar anteriores' : `Ver anteriores (${anteriores.length})`" size="small" rounded severity="secondary" class="anteriores" @click="verAnteriores = !verAnteriores" />
            </div>
          </section>
        </div>

        <!-- Croquis + cobro (en móvil, entre el viaje y el cliente) -->
        <aside ref="croquis" class="panel flex min-w-0 flex-1 scroll-mt-20 flex-col gap-3 @3xl:sticky @3xl:top-4 @3xl:col-start-2 @3xl:row-span-2 @3xl:row-start-1">
          <Transition name="croquis" mode="out-in" @enter="alMostrarCroquis">
            <!-- Hasta tener la salida y su ocupación, el esqueleto: ni carrocería vacía ni asientos que se ocupan de golpe. -->
            <div v-if="store.detalle && !store.cargandoDetalle" :key="`salida-${store.salidaId}`" class="flex flex-col gap-5 text-sm">
              <div class="pantalla">
                <div class="flex items-start justify-center gap-3 overflow-x-auto">
                  <BusMap ref="mapa" :elementos="store.detalle?.croquis ?? []" :estado="store.estadoAsiento" interactivo inspeccionable tablero tamano="md" class="justify-center" @asiento="(a) => a.id != null && store.alternarAsiento(a.id)" @ocupado="verOcupado" />
                  <AsientoOcupadoPopover ref="detalleAsiento" @anular="(b) => (anular = [b.id])" @reasignar="(b) => void store.iniciarReasignacion([b.id])" />
                  <BusMapLegend :items="leyenda" :conteos="conteos" vertical tablero />
                </div>
                <!-- Ocupación como la barra de autonomía de un tablero. -->
                <div class="ocupacion" role="meter" aria-label="Asientos ocupados" :aria-valuenow="store.ocupados.length" aria-valuemin="0" :aria-valuemax="store.asientosCroquis.length" :aria-valuetext="`${store.ocupados.length} de ${store.asientosCroquis.length} asientos ocupados`">
                  <span class="ocupacion__pista"><span class="ocupacion__nivel" :style="{ width: `${porcentajeOcupado}%` }" /></span>
                  <span class="ocupacion__lectura">{{ store.ocupados.length }} / {{ store.asientosCroquis.length }}</span>
                </div>
              </div>
              <div class="flex items-center justify-between gap-3">
                <span class="inline-flex items-center gap-2 rounded-full px-3 py-1 text-sm font-semibold tabular-nums" :class="store.totalAsientos ? 'bg-primary text-primary-contrast' : 'bg-surface-200 text-muted-color'" aria-live="polite">
                  <span class="text-base leading-none">{{ store.totalAsientos }}</span>
                  {{ store.totalAsientos === 1 ? "asiento" : "asientos" }}
                </span>
                <div class="flex items-baseline gap-2">
                  <span class="text-muted-color">Total</span>
                  <span class="text-xl font-semibold tabular-nums">{{ store.total?.texto ?? "—" }}</span>
                </div>
              </div>
              <Message v-if="store.errorCotizacion" severity="warn" :closable="false">
                {{ store.errorCotizacion }}
              </Message>
              <Message v-if="!store.cliente && store.totalAsientos" severity="info" :closable="false"> Elija el cliente para facturar. </Message>
              <!-- En el teléfono, en la barra fija de abajo. -->
              <div v-if="store.reasignacion" class="hidden flex-wrap justify-end gap-2 md:flex">
                <Button label="Reasignar" :loading="store.vendiendo" :disabled="!store.puedeReasignar" @click="confirmarReasignacion" />
              </div>
              <template v-else>
                <AsientosElegidos />
                <div class="hidden flex-wrap justify-end gap-2 md:flex">
                  <!-- Sin el permiso, en taquilla también: la venta pide una autorización (ADR-040). -->
                  <Button v-if="store.contexto?.permisos.cortesia || store.contexto?.canal === 'estacion'" label="Cortesía" severity="secondary" outlined :disabled="!store.puedeVender" v-tooltip.top="!store.contexto?.permisos.cortesia ? 'Requiere una autorización' : undefined" @click="abrirCobro(true)">
                    <template v-if="!store.contexto?.permisos.cortesia" #icon><icon name="lock-outline" class="mr-1" /></template>
                  </Button>
                  <Button :label="store.contexto?.canal === 'agencia' ? 'Vender' : 'Facturar'" :disabled="!store.puedeVender" @click="abrirCobro(false)" />
                </div>
              </template>
            </div>
            <div v-else key="vacio" class="relative flex flex-col gap-5 tex-sm">
              <div class="pantalla flex-row! items-start justify-center gap-3">
                <CroquisPlaceholder tablero />
                <BusMapLegend :items="leyenda" vertical tablero class="opacity-40" />
              </div>
              <div v-if="!store.cargandoDetalle" class="absolute inset-0 grid place-items-center p-4 -ml-[11px] mr-[20px]">
                <p class="m-0 flex items-center gap-2 rounded-full bg-surface-0 px-4 py-2 text-center text-sm text-muted-color shadow-md">
                  <icon name="directions-bus-outline" />
                  Elija una salida para ver sus asientos.
                </p>
              </div>
            </div>
          </Transition>
          <!-- Sin salida abierta, lo elegido en otras sigue a la vista y se puede cobrar. -->
          <div v-if="!store.detalle && !store.cargandoDetalle && store.totalAsientos && !store.reasignacion" class="flex flex-col gap-3 text-sm">
            <div class="flex items-baseline justify-end gap-2">
              <span class="text-muted-color">Total</span>
              <span class="text-xl font-semibold tabular-nums">{{ store.total?.texto ?? "—" }}</span>
            </div>
            <AsientosElegidos />
            <div class="hidden flex-wrap justify-end gap-2 md:flex">
              <Button v-if="store.contexto?.permisos.cortesia || store.contexto?.canal === 'estacion'" label="Cortesía" severity="secondary" outlined :disabled="!store.puedeVender" @click="abrirCobro(true)">
                <template v-if="!store.contexto?.permisos.cortesia" #icon><icon name="lock-outline" class="mr-1" /></template>
              </Button>
              <Button :label="store.contexto?.canal === 'agencia' ? 'Vender' : 'Facturar'" :disabled="!store.puedeVender" @click="abrirCobro(false)" />
            </div>
          </div>
        </aside>

        <!-- Cliente, pasajeros y observación -->
        <div class="flex min-w-0 flex-col gap-1 @3xl:col-start-1">
          <section class="panel cliente flex flex-col gap-2 @5xl:max-w-[50%]">
            <label class="flex items-center gap-1.5 font-semibold" for="venta-cliente"><icon name="person-search-outline" color="text-primary" />{{ store.reasignacion ? "Cliente de la venta" : "Cliente (facturar a)" }}</label>
            <div v-if="store.reasignacion">
              {{ store.cliente?.nombreCompleto ?? "—" }}<span v-if="store.cliente" class="text-muted-color"> · NIT {{ store.cliente.nit }}</span>
            </div>
            <ClienteBuscador v-else v-model="store.cliente" input-id="venta-cliente" :con-comodin="store.contexto?.canal === 'estacion'" />
          </section>
          <section v-if="store.detalle && store.puedeCobrarCompleto" class="panel flex flex-col gap-3">
            <label v-if="store.puedeCobrarCompleto" class="flex items-center gap-2 text-sm">
              <Checkbox v-model="store.cobrarTrayectoCompleto" binary input-id="venta-completo" @update:model-value="store.recotizar()" />
              <span> Cobrar la tarifa del trayecto completo ({{ store.detalle.ruta.origen.nombre }} → {{ store.detalle.ruta.destino.nombre }}) </span>
            </label>
          </section>

          <section v-if="store.totalAsientos && !store.reasignacion" class="panel flex flex-col gap-2">
            <div class="font-medium">Pasajeros</div>
            <div v-for="g in pasajerosPorSalida" :key="g.clave" class="flex flex-col gap-2">
              <div v-if="store.variasSalidas" class="text-xs text-muted-color">
                <span class="font-semibold text-color">{{ g.ruta }}</span> · {{ g.fecha }}<template v-if="g.empresa"> · {{ g.empresa }}</template>
              </div>
              <ul class="m-0 flex list-none flex-col gap-2 p-0">
                <li v-for="(linea, i) in g.lineas" :key="linea.asiento" class="grid grid-cols-[3rem_minmax(0,1fr)] items-center gap-2 @xl:grid-cols-[3rem_minmax(0,1fr)_6rem]">
                  <span class="font-mono text-lg font-semibold">{{ linea.numero }}</span>
                  <ClienteBuscador compacto :model-value="linea.pasajero ?? (i === 0 ? store.cliente : null)" :placeholder="i === 0 ? `Viaja: ${store.cliente?.nombreCompleto ?? 'el cliente'}` : 'Viaja: nombre del cliente o puede elegir otro cliente'" @update:model-value="store.fijarPasajero(g.clave, linea.asiento, $event)" />
                  <span class="col-start-2 text-right tabular-nums @xl:col-start-auto">{{ linea.precio }}</span>
                </li>
              </ul>
            </div>
          </section>
          <section v-if="store.detalle && conObservacion" class="panel">
            <label class="flex flex-col gap-1">
              <span class="font-medium">Observación</span>
              <InputText v-model="store.observacion" maxlength="255" placeholder="P. ej. viaja con mascota, se baja en un punto intermedio…" fluid />
            </label>
          </section>
        </div>
      </div>
    </div>

    <!-- Teléfono: el total y el cobro siempre a mano, abajo (deshabilitados hasta poder vender). -->
    <Teleport to="body">
      <div class="barra-movil fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t border-surface-200 bg-surface-0 px-4 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] shadow-[0_-2px_8px_rgb(0_0_0/0.06)] md:hidden">
        <div class="flex min-w-0 flex-col leading-tight" aria-live="polite">
          <span class="text-xs text-muted-color"
            >{{ store.totalAsientos }} {{ store.totalAsientos === 1 ? "asiento" : "asientos" }}<template v-if="store.variasSalidas"> · {{ store.grupos.length }} salidas</template></span
          >
          <span class="truncate text-lg font-semibold tabular-nums">{{ store.total?.texto ?? "—" }}</span>
        </div>
        <div class="flex shrink-0 gap-2">
          <Button v-if="store.reasignacion" label="Reasignar" :loading="store.vendiendo" :disabled="!store.puedeReasignar" @click="confirmarReasignacion" />
          <template v-else>
            <Button v-if="store.contexto?.permisos.cortesia || store.contexto?.canal === 'estacion'" label="Cortesía" severity="secondary" outlined :disabled="!store.puedeVender" @click="abrirCobro(true)">
              <template v-if="!store.contexto?.permisos.cortesia" #icon><icon name="lock-outline" class="mr-1" /></template>
            </Button>
            <Button :label="store.contexto?.canal === 'agencia' ? 'Vender' : 'Facturar'" :disabled="!store.puedeVender" @click="abrirCobro(false)" />
          </template>
        </div>
      </div>
    </Teleport>

    <CobroDialog v-model:visible="cobro" :cortesia="cortesia" @confirmar="confirmar" />
    <FacturacionFallidaDialog :fallo="store.falloFacturacion" :ocupado="store.vendiendo" :consecuencia="consecuenciaFallo" @cancelar="store.cancelarVenta()" @reintentar="reintentar" />
    <VentaExitosaDialog :comprobantes="store.falloFacturacion ? [] : store.comprobantes" :reasignacion="store.comprobanteReasignado" @cerrar="store.nuevaVenta()" />
    <AnularBoletosDialog :visible="anular.length > 0" :ids="anular" @update:visible="(v) => !v && (anular = [])" @listo="alAnular" />
    <AccionesSalida v-if="conAcciones" ref="acciones" con-ver @cambio="alCambiarSalida" />
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import BusMap from "@/shared/bus-map/BusMap.vue";
import CroquisPlaceholder from "@/shared/bus-map/CroquisPlaceholder.vue";
import type { AsientoCroquis } from "@/core/croquis/types";
import AsientoOcupadoPopover from "@/shared/bus-map/AsientoOcupadoPopover.vue";
import AnularBoletosDialog from "@/shared/boleto/AnularBoletosDialog.vue";
import BusMapLegend, { type ItemLeyenda } from "@/shared/bus-map/BusMapLegend.vue";
import { conteosPorEstado } from "@/core/venta/modelo";
import type { SalidaResumen } from "@/core/venta/types";
import ClienteBuscador from "@/shared/cliente/ClienteBuscador.vue";
import EmpresasCasillas from "@/shared/empresa/EmpresasCasillas.vue";
import CobroDialog from "./CobroDialog.vue";
import FacturacionFallidaDialog from "@/shared/facturacion/FacturacionFallidaDialog.vue";
import SalidasLista from "./SalidasLista.vue";
import { useAccesoStore } from "@/core/acceso/store";
import VentaExitosaDialog from "./VentaExitosaDialog.vue";
import AsientosElegidos from "./AsientosElegidos.vue";
import { fechaCorta, type OpcionesCobro, useVentaStore } from "./store";
import { imprimirTicket, ticketsPorAsiento } from "@/shared/boleto/ticket";
import type { Comprobante } from "@/core/venta/types";
import { useConfirm } from "primevue/useconfirm";
import { notify } from "@/core/notify";

const store = useVentaStore();
const route = useRoute();
const router = useRouter();
const confirm = useConfirm();
/** Boletos que se están anulando (desde el detalle del asiento). */
const anular = ref<number[]>([]);
const detalleAsiento = ref<InstanceType<typeof AsientoOcupadoPopover> | null>(null);
const mapa = ref<InstanceType<typeof BusMap> | null>(null);
const porcentajeOcupado = computed(() => (store.asientosCroquis.length ? Math.min(100, (store.ocupados.length / store.asientosCroquis.length) * 100) : 0));
/** Asientos de la salida abierta que se liberaron al anular: sus pasajeros salen al cerrarse el diálogo. */
let porDespedir: number[] = [];
watch(
  () => anular.value.length === 0,
  (cerrado) => {
    if (!cerrado || !porDespedir.length) return;
    const asientos = porDespedir;
    porDespedir = [];
    // Después de que se va el diálogo, para que se vea salir al pasajero.
    window.setTimeout(() => mapa.value?.despedir(asientos), 220);
  },
);
const verOcupado = (a: AsientoCroquis, e: MouseEvent) => {
  if (store.salidaId && a.id != null) void detalleAsiento.value?.abrir(e, store.salidaId, a.id);
};
const cobro = ref(false);
const cortesia = ref(false);
let ultimasOpciones: OpcionesCobro | null = null;

/** Columnas de la página y croquis: si están apiladas (móvil), al elegir una salida se baja hasta el croquis. */
const grilla = ref<HTMLElement | null>(null);
const croquis = ref<HTMLElement | null>(null);
const apilado = () => !!grilla.value && getComputedStyle(grilla.value).gridTemplateColumns.trim().split(/\s+/).length === 1;
let bajarAlCroquis = false;
function elegirSalida(id: number) {
  bajarAlCroquis = apilado();
  void store.elegirSalida(id);
}
/** Crear la tarifa del viaje sin tarifa: el formulario de tarifa llega con el viaje, la empresa y la clase de bus. */
const acceso = useAccesoStore();
const puedeCrearTarifa = computed(() => acceso.puedeRecurso("BoletoTarifa", "editar"));

/**
 * «Más acciones» de cada salida, las mismas que en `/salidas` (pausar la
 * venta, cambiar bus, editar…), para quien ve la gestión de salidas. El menú
 * es de la gestión de salidas: se baja solo cuando hace falta.
 */
const AccionesSalida = defineAsyncComponent(() => import("@/features/salida/AccionesSalida.vue"));
const conAcciones = computed(() => acceso.puede("salida.ver"));
const acciones = ref<{ abrir: (e: Event, salida: number) => Promise<void> } | null>(null);
function abrirAcciones(e: MouseEvent, salida: SalidaResumen) {
  void acciones.value?.abrir(e, salida.id);
}
/** Tras pausar, editar o cambiar el bus: la lista y, si está abierta, la salida elegida. */
async function alCambiarSalida() {
  const abierta = store.salidaId;
  await store.cargarSalidas();
  if (abierta != null && store.salidas.some((r) => r.id === abierta)) {
    store.cerrarSalida();
    await store.elegirSalida(abierta);
  }
}
function crearTarifa(salida: SalidaResumen) {
  const trayecto = salida.viaje?.trayecto;
  if (trayecto == null) return;
  void router.push({
    name: "entity-form",
    params: { entity: "BoletoTarifa" },
    query: {
      trayecto: String(trayecto),
      ...(salida.empresa ? { empresa: String(salida.empresa.id) } : {}),
      ...(salida.bus?.claseId != null ? { busClase: String(salida.bus.claseId) } : {}),
    },
  });
}
/**
 * Se baja cuando entra el croquis de la salida (no al terminar de cargar): con
 * `out-in` el skeleton ya salió, el detalle del viaje ya está encima y la
 * página tiene su alto final.
 */
function alMostrarCroquis() {
  abrirAsientoPedido();
  if (!bajarAlCroquis || !store.detalle) return;
  bajarAlCroquis = false;
  const suave = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  void nextTick(() => croquis.value?.scrollIntoView({ behavior: suave ? "smooth" : "auto", block: "start" }));
}

/** Hoy solo se ven las salidas que aún no han salido; cualquier otro día (o un rango), todas. */
const ahora = ref(Date.now());
const reloj = window.setInterval(() => (ahora.value = Date.now()), 60_000);
onBeforeUnmount(() => window.clearInterval(reloj));
const verAnteriores = ref(false);
/** La observación es de la venta: se pide cuando ya hay cliente (y no al reasignar). */
const conObservacion = computed(() => !store.reasignacion && !!store.cliente);
const esHoy = computed(() => store.fecha.toDateString() === new Date(ahora.value).toDateString());
const horaInicio = (r: SalidaResumen) => new Date(r.viaje?.sube.hora ?? r.salidaEstacion ?? r.salida).getTime();
const anteriores = computed(() => (esHoy.value ? store.salidasVisibles.filter((r) => horaInicio(r) < ahora.value) : []));
const salidasMostradas = computed(() => (esHoy.value && !verAnteriores.value ? store.salidasVisibles.filter((r) => horaInicio(r) >= ahora.value) : store.salidasVisibles));
watch(
  () => store.fecha.toDateString(),
  () => (verAnteriores.value = false),
);

/** Los recomendados no tienen renglón en la leyenda: cuentan como disponibles. */
const conteos = computed(() => {
  const n = conteosPorEstado(store.detalle?.croquis ?? [], store.estadoAsiento);
  const recomendados = Object.entries(n).reduce((total, [estado, k]) => (estado.startsWith("recomendado-") ? total + (k ?? 0) : total), 0);
  return { ...n, disponible: (n.disponible ?? 0) + recomendados };
});

/** Paginado por día: mueve la fecha y recarga las salidas. */
function moverDia(delta: number) {
  const d = new Date(store.fecha);
  d.setDate(d.getDate() + delta);
  store.fecha = d;
  void store.cargarSalidas();
}
/** "Ayer"/"Mañana" respecto de hoy; si ya se navegó, el día de la semana y la fecha. */
function etiquetaDia(delta: number) {
  const d = new Date(store.fecha);
  d.setDate(d.getDate() + delta);
  const dif = Math.round((new Date(d.toDateString()).getTime() - new Date(new Date().toDateString()).getTime()) / 86_400_000);
  if (dif === -1) return "Ayer";
  if (dif === 0) return "Hoy";
  if (dif === 1) return "Mañana";
  return new Intl.DateTimeFormat("es-GT", {
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(d);
}
/** Sin los recomendados: en el croquis parpadean entre libre y el estado de su vecino, sin renglón propio. */
const leyenda: ItemLeyenda[] = ["disponible", "ocupado", "ocupado-web", "ocupado-agencia", "reservado", "cortesia", "voucher"];

/** Los pasajeros de cada salida elegida, sus asientos por número. */
const pasajerosPorSalida = computed(() =>
  store.grupos.map((g) => {
    const precios = new Map(g.cotizacion?.asientos.map((a) => [a.asiento, a.precio.texto]));
    return {
      clave: g.clave,
      ruta: g.ruta,
      fecha: fechaCorta(g.fecha),
      empresa: g.empresa,
      lineas: g.asientos.map((asiento) => ({ asiento, numero: g.numeros[asiento] ?? asiento, precio: precios.get(asiento) ?? "—", pasajero: g.pasajeros[asiento] ?? null })).sort((a, b) => a.numero - b.numero),
    };
  }),
);

/** Llegó desde un asiento relacionado (`?asiento=`): se abre su detalle en el croquis que acaba de entrar. */
function abrirAsientoPedido() {
  const asiento = store.asientoPorAbrir;
  if (asiento === null) return;
  store.asientoPorAbrir = null;
  const boton = croquis.value?.querySelector<HTMLButtonElement>(`[data-asiento="${asiento}"]:not(:disabled)`);
  if (!boton) return;
  // Fuera de la vista (teléfono: el croquis va debajo de las salidas) primero se baja: el popover
  // se cierra con el scroll. Se abre después (terminado el scroll y con el popover del croquis ya montado).
  const r = boton.getBoundingClientRect();
  const visible = r.top >= 0 && r.bottom <= window.innerHeight;
  if (!visible) boton.scrollIntoView({ block: "center" });
  window.setTimeout(() => boton.click(), visible ? 0 : 150);
}

/**
 * Llegó con una salida pedida: desde el calendario (`fecha`, `salida`) o desde un
 * asiento relacionado de otra salida (además `sube`, `baja` y `asiento`: ese tramo
 * en los filtros y el detalle del asiento abierto). El enlace desde esta misma
 * pantalla también pasa por aquí: la URL nueva vuelve a montarla.
 */
async function abrirPedido() {
  const fechaPedida = String(route.query.fecha ?? "");
  const salidaPedida = Number(route.query.salida ?? 0);
  const entero = (v: unknown) => {
    const n = Number(v ?? 0);
    return Number.isInteger(n) && n > 0 ? n : null;
  };
  const sube = entero(route.query.sube);
  const baja = entero(route.query.baja);
  const asiento = entero(route.query.asiento);
  if (/^\d{4}-\d{2}-\d{2}$/.test(fechaPedida)) {
    const [y, m, d] = fechaPedida.split("-").map(Number);
    store.fecha = new Date(y!, m! - 1, d!);
  }
  if (!store.contexto) await store.iniciar();
  if (Number.isInteger(salidaPedida) && salidaPedida > 0) {
    // Sin el filtro de empresa (ni el de taquilla, salvo el tramo pedido), la salida aparece en la lista aunque no pase por esta estación.
    store.estacionId = sube;
    store.destinoId = baja;
    store.empresaIds = [];
    await store.cargarSalidas();
    // El tramo del boleto no siempre es uno que la salida ofrece (datos del legado): sin filtros, sí aparece.
    if ((sube !== null || baja !== null) && !store.salidas.some((r) => r.id === salidaPedida)) {
      store.estacionId = null;
      store.destinoId = null;
      await store.cargarSalidas();
    }
    // El detalle del asiento lo abre el croquis al entrar (`alMostrarCroquis`): esta llamada
    // puede seguir con la pantalla ya desmontada, porque cambiar la URL la vuelve a montar.
    store.asientoPorAbrir = asiento;
    await router.replace({ query: { ...route.query, salida: undefined, fecha: undefined, sube: undefined, baja: undefined, asiento: undefined } });
    await store.elegirSalida(salidaPedida);
  } else if (fechaPedida) await store.cargarSalidas();
}

onMounted(async () => {
  await abrirPedido();
  // Llegó desde un listado de boletos con «Reasignar».
  const ids = String(route.query.reasignar ?? "")
    .split(",")
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0);
  if (ids.length) {
    await router.replace({ query: { ...route.query, reasignar: undefined } });
    await store.iniciarReasignacion(ids);
  }
});

const numeroDe = (asiento: number) => store.asientosCroquis.find((a) => a.id === asiento)?.numero ?? asiento;
const fechaHoraCorta = (iso: string) =>
  new Intl.DateTimeFormat("es-GT", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));

/** Se anuló algo desde el detalle del asiento: el croquis y las salidas se vuelven a leer. */
function alAnular(_r: unknown, asientos: Array<{ salida: number; asiento: number }>) {
  porDespedir = asientos.filter((a) => a.salida === store.salidaId).map((a) => a.asiento);
  void store.cargarSalidas();
  if (store.salidaId) void store.elegirSalida(store.salidaId).then(() => notify.success("Croquis actualizado"));
}

function confirmarReasignacion() {
  const n = store.reasignacion?.boletos.length ?? 0;
  confirm.require({
    header: "Confirmar reasignación",
    message: `¿Reasignar ${n === 1 ? "el boleto" : `los ${n} boletos`} a la salida elegida? El boleto original quedará reasignado y su asiento libre.`,
    acceptProps: { label: "Reasignar" },
    rejectProps: { label: "Cancelar", severity: "secondary" },
    accept: async () => {
      const c = await store.reasignar();
      if (c) void imprimirTicket(c);
    },
  });
}

function abrirCobro(esCortesia: boolean) {
  cortesia.value = esCortesia;
  cobro.value = true;
}

async function confirmar(opciones: OpcionesCobro) {
  ultimasOpciones = opciones;
  const hechos = await store.vender(opciones);
  cobro.value = false;
  void imprimir(hechos, opciones.imprimirPorSeparado);
}

async function reintentar(sinFactura: boolean) {
  if (!ultimasOpciones) return;
  void imprimir(await store.vender({ ...ultimasOpciones, sinFacturaElectronica: sinFactura }), ultimasOpciones.imprimirPorSeparado);
}

/** Un ticket por venta (por salida) o, por separado, uno por asiento; uno tras otro. */
async function imprimir(comprobantes: Comprobante[], porSeparado = false) {
  for (const c of comprobantes) for (const t of porSeparado ? ticketsPorAsiento(c) : [c]) await imprimirTicket(t);
}

/** Qué quedó sin hacer cuando el certificador falla a mitad de una venta en varias salidas. */
const consecuenciaFallo = computed(() => {
  const vendidas = store.comprobantes.length;
  if (!vendidas) return undefined;
  return `${vendidas === 1 ? "La venta anterior sí quedó registrada" : `Las ${vendidas} ventas anteriores sí quedaron registradas`}; esta no, y sus asientos siguen libres.`;
});
</script>

<style scoped>
/*
 * Pantalla del croquis: como la de un tablero de auto, un vidrio apenas
 * iluminado desde arriba que contiene el bus, la leyenda y la ocupación.
 */
.pantalla {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  padding: 1.125rem 0.75rem 0.875rem;
  border-radius: 1.25rem;
  border: 1px solid color-mix(in srgb, var(--p-text-color) 9%, transparent);
  background:
    radial-gradient(120% 65% at 50% 0%, color-mix(in srgb, var(--p-primary-color) 9%, transparent), transparent 72%),
    color-mix(in srgb, var(--p-text-color) 2.5%, var(--p-content-background));
  box-shadow:
    inset 0 1px 0 color-mix(in srgb, var(--p-content-background) 70%, transparent),
    inset 0 -18px 30px -30px color-mix(in srgb, var(--p-text-color) 45%, transparent);
}
/* Ocupación: la barra de autonomía del tablero, en diez tramos. */
.ocupacion {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding-inline: 0.375rem;
}
.ocupacion__pista {
  flex: 1;
  height: 0.375rem;
  border-radius: 999px;
  overflow: hidden;
  background: color-mix(in srgb, var(--p-text-color) 9%, transparent);
  mask: repeating-linear-gradient(90deg, #000 0 calc(10% - 3px), transparent calc(10% - 3px) 10%);
}
.ocupacion__nivel {
  display: block;
  height: 100%;
  background: linear-gradient(90deg, color-mix(in srgb, var(--p-primary-color) 45%, var(--p-content-background)), var(--p-primary-color));
  transition: width 0.45s var(--ease, ease);
}
.ocupacion__lectura {
  font-size: 0.75rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--p-text-muted-color);
}
@media (prefers-reduced-motion: reduce) {
  .ocupacion__nivel {
    transition: none;
  }
}
.croquis-enter-active,
.croquis-leave-active {
  transition:
    opacity 0.25s ease,
    transform 0.25s ease;
}
.croquis-enter-from,
.croquis-leave-to {
  opacity: 0;
  transform: translateY(0.5rem);
}
@media (prefers-reduced-motion: reduce) {
  .croquis-enter-active,
  .croquis-leave-active {
    transition: none;
  }
}
.panel {
  padding: 1rem;
}
/* Cliente: se distingue del resto con un acento del color primario. */
.cliente {
  border-left: 3px solid var(--p-surface-600);
  border-radius: var(--p-content-border-radius, 0.5rem);
  background: color-mix(in srgb, var(--p-surface-300) 7%, transparent);
}
.anteriores {
  position: absolute;
  left: 50%;
  top: 0.55rem;
  z-index: 3;
  transform: translateX(-50%);
  background: var(--p-surface-200);
  color: var(--p-surface-700);
  padding: 0.1875rem 0.625rem;
  opacity: 0.6;
  margin-top: -0.625rem;
  min-height: auto;
  border: 1px solid var(--p-surface-300);
  &:hover {
    background: var(--p-surface-100) !important;
    border: 1px solid var(--p-surface-400);

    opacity: 1;
  }
  & > :deep(span) {
    font-weight: 700 !important;
    font-size: 0.75rem !important;
  }
}
@media (width >= 48rem) {
  /* Justo bajo la cabecera de la tabla. */
  .anteriores {
    top: 2.5rem;
  }
}

.filtro {
  position: relative;
}
/* Móvil: menos aire vertical (paneles, etiquetas e inputs) sin achicar la letra. */
@media (width < 48rem) {
  .panel {
    padding: 0.375rem 0;
  }
  .panel.cliente {
    padding: 0.625rem 0.75rem;
  }
  .filtro {
    gap: 0.125rem;
  }
  .filtro > span {
    font-size: 0.8125rem;
    line-height: 1.2;
  }
  .venta {
    --p-inputtext-padding-y: 0.375rem;
    --p-select-padding-y: 0.375rem;
    --p-multiselect-padding-y: 0.25rem;
    --p-autocomplete-padding-y: 0.375rem;
  }
}
</style>
