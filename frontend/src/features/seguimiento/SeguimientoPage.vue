<!--
  Mapa en tiempo real de buses en recorrido. Muestra las salidas en recorrido; mientras no haya GPS reales, la posición se infiere del
  cronograma (distancia, hora y velocidad media) y el navegador anima los
  buses con el reloj; la lista se refresca cada 30 s. Un bus con lectura GPS
  vigente se pinta tal cual la entrega el servidor. Filtros por empresa y
  salida (que enfoca el bus y su ruta).
  Contenido angosto: mapa y lista apilados; desde 56rem de ancho: lado a lado.
  Por defecto solo los buses que envían GPS; el interruptor "Solo con GPS" apagado muestra también los simulados.
  Con "Solo con GPS" no se dibujan las rutas ni sus enclaves: solo los buses y, en raya discontinua, la trayectoria
  que cada uno va dejando con sus lecturas (se guarda en el navegador mientras la página está abierta; "Actualizar" la borra
  y vuelve a empezar desde la lectura siguiente).
  Interruptor "Nombres de enclaves": chip con el nombre junto a cada punto (si no, solo al pasar el cursor).
  Maximizar (o Esc para salir): filtros, mapa y lista cubren toda la pantalla.
  Un bus con GPS ofrece «Reproducir lo recorrido»: su trayectoria guardada en `/seguimiento/reproducir` (ADR-050).
  Temporal: los teléfonos de prueba (nombre acordado en vez de código de bus; solo para quien ve todas las empresas) se
  pintan aparte, en gris oscuro y sin filtros, con su estela y «Reproducir» de su última trayectoria (la en curso o la que terminó al detenerse).
-->
<template>
  <div class="@container flex flex-col gap-4" :class="maximizado ? 'fixed inset-0 z-[900] overflow-auto bg-surface-0 p-3' : ''">
    <span class="flex items-center gap-2 text-xs text-muted-color ml-auto" aria-live="polite">
      <span class="inline-block size-2 rounded-full" :class="error ? 'bg-red-500' : 'bg-green-500'" />
      <template v-if="actualizado">Actualizado {{ horaDe(actualizado) }}</template>
      <template v-else>Cargando…</template>
      <Button size="small" text rounded class="tap-target" aria-label="Actualizar ahora" :loading="cargando" @click="reiniciarTrayectorias"><icon name="refresh" /></Button>
      <Button size="small" text rounded class="tap-target" :aria-label="maximizado ? 'Salir de pantalla completa' : 'Maximizar mapa'" :title="maximizado ? 'Salir de pantalla completa (Esc)' : 'Maximizar'" :aria-pressed="maximizado" @click="alternarMaximizado">
        <icon :name="maximizado ? 'fullscreen-exit' : 'fullscreen'" />
      </Button>
    </span>

    <!-- Mismas columnas que mapa + lista: el borde derecho de las empresas es el del mapa. -->
    <section class="grid grid-cols-1 gap-3 @4xl:grid-cols-[minmax(0,1fr)_22rem] @4xl:items-end">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <label class="flex w-full flex-col gap-1 @xl:w-[28rem]">
          <span class="text-xs font-medium text-muted-color">Salida</span>
          <Select v-model="filtro.salidaId" :options="opcionesSalida" option-label="etiqueta" option-value="id" show-clear filter placeholder="Todas" fluid :disabled="opcionesSalida.length === 0" @change="alCambiarSalida" />
        </label>
        <div v-if="(datos?.empresas.length ?? 0) > 1" class="flex flex-wrap items-center justify-end gap-2">
          <!-- El punto es el color de la empresa en el mapa: la leyenda de los buses. -->
          <button v-for="e in datos?.empresas" :key="e.id" type="button" class="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs pointer-coarse:py-2 font-semibold" :class="filtro.empresaId === e.id ? 'border-primary bg-primary text-primary-contrast' : 'border-surface-300 bg-transparent text-color'" :aria-pressed="filtro.empresaId === e.id" @click="alternarEmpresa(e.id)">
            <span class="inline-block size-2.5 shrink-0 rounded-full ring-1 ring-surface-0" :style="{ background: colorEmpresa(e.color) }" aria-hidden="true" />
            {{ e.nombre }}
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-color">
        <label class="flex cursor-pointer items-center gap-2">
          <ToggleSwitch v-model="filtro.soloGps" input-id="solo-gps" @update:model-value="alCambiarFuente" />
          <span>Solo con GPS</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2">
          <ToggleSwitch v-model="mostrarNombres" input-id="nombres-enclaves" />
          <span>Nombres de enclaves</span>
        </label>
        <span class="flex items-center gap-2">
          <icon name="directions-bus-outline" />
          {{ visibles.length }} {{ visibles.length === 1 ? "bus" : "buses" }} {{ filtro.soloGps ? "con GPS" : "en recorrido" }}<template v-if="filtro.soloGps && simulados > 0"> · {{ simulados }} sin GPS</template>
        </span>
      </div>
    </section>

    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-else-if="datos && datos.sinTrazado > 0" severity="warn" :closable="false"> {{ datos.sinTrazado }} {{ datos.sinTrazado === 1 ? "salida no se muestra" : "salidas no se muestran" }} porque las estaciones de su ruta no tienen ubicación. </Message>

    <div class="grid grid-cols-1 gap-4 @4xl:grid-cols-[minmax(0,1fr)_22rem]" :class="maximizado ? 'min-h-0 flex-1 grid-rows-[minmax(18rem,1fr)_auto] @4xl:grid-rows-1' : ''">
      <!-- La clase dinámica va en el padre: Vue reescribiría el class del contenedor de MapLibre y le borraría las clases que él añade. -->
      <div class="relative min-h-0" :class="{ 'mapa-maximizado': maximizado }">
        <div ref="mapaEl" class="mapa-pantalla rounded-border border border-surface-200" role="application" aria-label="Mapa de buses en recorrido" />
        <p v-if="datos && !cargando && visibles.length === 0 && telefonos.length === 0" class="pointer-events-none absolute inset-x-0 top-1/2 z-[500] mx-auto w-fit -translate-y-1/2 rounded-border bg-surface-0/90 px-3 py-2 text-sm shadow">{{ filtro.soloGps ? "Ningún bus está enviando GPS" : "No hay buses en recorrido" }}{{ hayFiltro ? " con este filtro" : " en este momento" }}.<template v-if="filtro.soloGps && simulados > 0"> Apague «Solo con GPS» para ver los {{ simulados }} simulados.</template></p>
      </div>

      <aside class="flex min-h-0 flex-col gap-3" :class="maximizado ? 'overflow-y-auto' : ''">
        <article v-if="seleccionado" class="flex flex-col gap-2" aria-label="Detalle del bus">
          <header class="flex items-start justify-between gap-2">
            <div class="min-w-0">
              <p class="m-0 truncate text-sm font-semibold">{{ seleccionado.origen }} → {{ seleccionado.destino }}</p>
              <p class="m-0 text-xs text-muted-color">{{ seleccionado.empresa }} · salió {{ horaDe(seleccionado.partida) }}</p>
            </div>
            <Tag :value="seleccionado.posicion.fuente === 'gps' ? 'GPS' : 'Simulada'" :severity="seleccionado.posicion.fuente === 'gps' ? 'success' : 'secondary'" />
          </header>
          <p v-if="!seleccionado.marcadaIniciada" class="m-0 text-xs text-muted-color">En el sistema figura «{{ seleccionado.estadoSistema }}»; se asume que ya salió por su hora y sus boletos vendidos.</p>
          <ProgressBar :value="Math.round((seleccionadoPos?.progreso ?? 0) * 100)" :show-value="false" style="height: 0.5rem" />
          <dl class="m-0 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            <dt class="text-muted-color">Estado</dt>
            <dd class="m-0">{{ ETIQUETA_ESTADO[seleccionadoPos?.estado ?? "en_ruta"] }}</dd>
            <dt class="text-muted-color">Recorrido</dt>
            <dd class="m-0">{{ (seleccionadoPos?.km ?? 0).toFixed(0) }} de {{ seleccionado.kilometros.toFixed(0) }} km</dd>
            <dt class="text-muted-color">Velocidad</dt>
            <dd class="m-0">{{ (seleccionadoPos?.velocidadKmh ?? 0).toFixed(0) }} km/h</dd>
            <dt class="text-muted-color">Próxima estación</dt>
            <dd class="m-0">{{ seleccionadoProxima ? `${seleccionadoProxima.nombre} (${horaDe(seleccionadoProxima.llegada)}, ${duracion(seleccionadoProxima.llegada - ahora)})` : "—" }}</dd>
            <dt class="text-muted-color">Llegada estimada</dt>
            <dd class="m-0">{{ horaDe(seleccionado.llegadaEstimada) }}</dd>
            <dt class="text-muted-color">Bus</dt>
            <dd class="m-0">
              {{ seleccionado.bus }}<template v-if="seleccionado.placa"> · {{ seleccionado.placa }}</template>
            </dd>
            <dt class="text-muted-color">Piloto</dt>
            <dd class="m-0">{{ seleccionado.piloto ?? "Sin asignar" }}</dd>
            <dt class="text-muted-color">Ruta</dt>
            <dd class="m-0">{{ seleccionado.rutaNombre }}</dd>
          </dl>
          <!-- Hora estimada por parada (ADR-064): el horario de la salida corregido con el atraso del bus. -->
          <section v-if="llegadas" class="flex flex-col gap-1" aria-label="Llegada a cada parada">
            <div class="flex items-center justify-between gap-2">
              <h3 class="m-0 text-xs font-semibold uppercase tracking-wide text-muted-color">Paradas</h3>
              <Tag :value="etiquetaAtraso(llegadas.atrasoMinutos)" :severity="SEVERIDAD_ATRASO[puntualidad(llegadas.atrasoMinutos)]" class="!text-xs" />
            </div>
            <ol class="m-0 flex list-none flex-col gap-0.5 p-0 text-xs">
              <li v-for="p in llegadas.paradas" :key="p.enclave" class="flex items-baseline justify-between gap-2" :class="p.paso ? 'text-muted-color' : ''">
                <span class="min-w-0 truncate">{{ p.nombre }}</span>
                <span class="shrink-0 tabular-nums">
                  <template v-if="p.paso">ya pasó</template>
                  <template v-else-if="p.estimada !== null">
                    <s v-if="p.programada !== null && Math.abs(p.estimada - p.programada) >= 300" class="mr-1 text-muted-color">{{ horaDe(p.programada) }}</s>{{ horaDe(p.estimada) }}
                  </template>
                  <template v-else>—</template>
                </span>
              </li>
            </ol>
          </section>
          <RouterLink v-if="seleccionado.posicion.fuente === 'gps'" :to="{ name: 'seguimiento-reproducir', query: { salida: seleccionado.salidaId } }" class="flex items-center gap-1 self-start text-xs font-medium text-primary">
            <icon name="replay" sm />
            Reproducir lo recorrido
          </RouterLink>
        </article>

        <ul v-if="telefonos.length" class="m-0 flex list-none flex-col gap-1.5 p-0" aria-label="Teléfonos de prueba">
          <li v-for="x in telefonos" :key="x.dispositivo" class="flex items-center gap-2 rounded-border border border-dashed border-surface-300 p-2 text-sm">
            <button type="button" class="flex min-w-0 flex-1 items-center gap-2 bg-transparent p-0 text-left" @click="enfocarTelefono(x)">
              <span class="inline-block size-3 shrink-0 rounded-full" :style="{ background: COLOR_TELEFONO }" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">Teléfono de prueba {{ x.dispositivo }}</span>
                <span class="block truncate text-xs text-muted-color">{{ x.posicion.velocidadKmh.toFixed(0) }} km/h · lectura {{ horaDe(x.posicion.instante) }} · desde {{ horaDe(x.desde) }}</span>
              </span>
            </button>
            <RouterLink :to="{ name: 'seguimiento-reproducir', query: { dispositivo: x.dispositivo, desde: x.desde } }" class="tap-target flex shrink-0 items-center justify-center text-primary" aria-label="Reproducir lo recorrido" title="Reproducir lo recorrido">
              <icon name="replay" />
            </RouterLink>
          </li>
        </ul>

        <ul class="m-0 flex list-none flex-col gap-1.5 p-0" :class="maximizado ? '' : '@4xl:max-h-[28rem] @4xl:overflow-y-auto'" aria-label="Buses en recorrido">
          <li v-for="b in visibles" :key="b.salidaId">
            <button type="button" class="flex w-full items-center gap-2 rounded-border border bg-transparent p-2 text-left text-sm" :class="b.salidaId === seleccionadoId ? 'border-primary' : 'border-surface-200'" :aria-pressed="b.salidaId === seleccionadoId" @click="elegir(b.salidaId, true)">
              <span class="inline-block size-3 shrink-0 rounded-full" :style="{ background: colorEmpresa(b.empresaColor) }" />
              <span class="min-w-0 flex-1">
                <span class="block truncate font-medium">{{ b.origen }} → {{ b.destino }}</span>
                <span class="block truncate text-xs text-muted-color">{{ b.empresa }} · bus {{ b.bus }} · {{ horaDe(b.partida) }}</span>
              </span>
              <span class="shrink-0 text-xs tabular-nums text-muted-color">{{ Math.round((estimadas.get(b.salidaId)?.progreso ?? 0) * 100) }}%</span>
            </button>
          </li>
        </ul>
        <p v-if="!filtro.soloGps" class="m-0 text-xs text-muted-color">Las posiciones sin GPS son una simulación a partir de la hora de salida, la distancia de la ruta y una velocidad media. Se reemplazan por la lectura del GPS cuando el bus la envíe.</p>
      </aside>
    </div>
  </div>
</template>

<script setup lang="ts">
import type { LineLayerSpecification, Map as MapaLibre, Marker } from "maplibre-gl";
import { fetchBusesEnRecorrido, fetchLlegadas } from "@/core/seguimiento/api";
import { etiquetaAtraso, puntualidad, type Llegadas, type Puntualidad } from "@/core/seguimiento/llegadas";
import { FILTRO_VACIO, filtrarBuses, filtroVigente, salidasDisponibles } from "@/core/seguimiento/filtro";
import { estilosPorRuta, posicionEnArco, trazadoArqueado } from "@/core/seguimiento/arco";
import { posicionEn, proximaParada } from "@/core/seguimiento/posicion";
import type { BusEnRecorrido, FiltroSeguimiento, PosicionEstimada, RespuestaSeguimiento, TelefonoEnVivo } from "@/core/seguimiento/types";
import { HttpError } from "@/core/http";
import { BLANCO, Etiquetas, asegurarCapas, encuadrar, fijarDatos, globoAlPasar } from "@/shared/mapa/capas";
import { aLngLat, coleccion, linea, lineas, punto, type LatLng } from "@/shared/mapa/geo";
import { maplibregl } from "@/shared/mapa/maplibre";
import { useMapa } from "@/shared/mapa/useMapa";
import { COLOR_TELEFONO, colorEmpresa, colorEmpresaEnMapa } from "./colores";
import { elementoBus, pintarBus } from "./marcador";
import { ETIQUETA_ESTADO, ORIGEN_COORDENADA, duracion, horaDe } from "./formato";

const REFRESCO_MS = 30_000;
const ANIMACION_MS = 1_000;
/** Raya de las rutas y estelas: 6 px de trazo y 6 de hueco con línea de 3 px (MapLibre mide en anchos de línea). */
const RAYA = [2, 2];
/** La misma raya corrida 6 px: dos rutas que comparten tramo alternan sus guiones. */
const RAYA_CORRIDA = [0, 2, 2, 0];

const mapaEl = ref<HTMLElement | null>(null);
const datos = ref<RespuestaSeguimiento | null>(null);
const cargando = ref(false);
const error = ref("");
const actualizado = ref<number | null>(null);
const filtro = reactive<FiltroSeguimiento>({ ...FILTRO_VACIO });
const seleccionadoId = ref<number | null>(null);
/** Reloj del servidor en segundos: el del navegador corregido con el desfase de la última respuesta. */
const ahora = ref(Math.floor(Date.now() / 1000));
const estimadas = ref(new Map<number, PosicionEstimada>());

let desfaseMs = 0;
let temporizador: ReturnType<typeof setInterval> | undefined;
let animacion: ReturnType<typeof setInterval> | undefined;
let carga = 0;
let etiquetas: Etiquetas | null = null;
const maximizado = ref(false);
const mostrarNombres = ref(false);
const marcadores = new Map<number, Marker>();
const marcadoresTelefono = new Map<string, Marker>();
/** Lecturas GPS recibidas de cada salida desde que se abrió la página (o desde el último "Actualizar"). */
const trayectorias = new Map<number, { instante: number; puntos: [number, number][] }>();
/** Lo mismo de cada teléfono de prueba, en su trayectoria en curso. */
const estelas = new Map<string, { desde: number; instante: number; puntos: [number, number][] }>();

const { mapa, listo } = useMapa(mapaEl, (m) => {
  etiquetas = new Etiquetas(m);
  prepararCapas(m);
  // Sin los chips, el nombre de la estación (y de dónde sale su ubicación) al pasar el cursor.
  globoAlPasar(m, "seg-estaciones", (p) => (mostrarNombres.value ? null : `${escapar(String(p.nombre ?? ""))}${p.exacta ? "" : `<br><small>${escapar(String(p.nota ?? ""))}</small>`}`));
  refrescarVista();
  dibujarTelefonos();
  if (datos.value) enfocar(visibles.value, false);
});

/** Curvatura y fase de guiones de cada ruta, fijas aunque el filtro cambie. */
const estilos = computed(() => estilosPorRuta((datos.value?.buses ?? []).map((b) => b.ruta)));
const arcoDe = (b: BusEnRecorrido) => estilos.value.get(b.ruta)?.k ?? 0;
const visibles = computed(() => filtrarBuses(datos.value?.buses ?? [], filtro));
const telefonos = computed<TelefonoEnVivo[]>(() => datos.value?.telefonos ?? []);
const hayFiltro = computed(() => filtro.empresaId !== null || filtro.salidaId !== null);
/** Buses en recorrido que el filtro "Solo con GPS" deja fuera. */
const simulados = computed(() => filtrarBuses(datos.value?.buses ?? [], { ...filtro, salidaId: null, soloGps: false }).length - filtrarBuses(datos.value?.buses ?? [], { ...filtro, salidaId: null }).length);
const opcionesSalida = computed(() => salidasDisponibles(datos.value?.buses ?? [], filtro.empresaId, filtro.soloGps).map((b) => ({ id: b.salidaId, etiqueta: `${horaDe(b.partida)} · ${b.origen} → ${b.destino} · bus ${b.bus}` })));
const seleccionado = computed<BusEnRecorrido | null>(() => visibles.value.find((b) => b.salidaId === seleccionadoId.value) ?? null);
const seleccionadoPos = computed(() => (seleccionado.value ? (estimadas.value.get(seleccionado.value.salidaId) ?? null) : null));
const seleccionadoProxima = computed(() => (seleccionado.value ? proximaParada(seleccionado.value, ahora.value) : null));

/** Llegadas del bus elegido: se piden al elegirlo y con cada actualización del mapa. */
const SEVERIDAD_ATRASO: Record<Puntualidad, string> = { a_tiempo: "success", atrasado: "warn", adelantado: "info", sin_dato: "secondary" };
const llegadas = shallowRef<Llegadas | null>(null);
async function cargarLlegadas() {
  const id = seleccionadoId.value;
  if (id === null) {
    llegadas.value = null;
    return;
  }
  try {
    const r = await fetchLlegadas(id, true);
    if (id === seleccionadoId.value) llegadas.value = r;
  } catch {
    // El detalle del bus sigue sin la lista de paradas.
    if (id === seleccionadoId.value) llegadas.value = null;
  }
}
watch(seleccionadoId, () => {
  llegadas.value = null;
  void cargarLlegadas();
});

const pintar = (el: HTMLElement, b: BusEnRecorrido, p: PosicionEstimada, activo: boolean) => pintarBus(el, { color: colorEmpresa(b.empresaColor), rumbo: p.rumbo, activo, quieto: p.estado !== "en_ruta" });

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Fuentes vacías y capas, de abajo arriba: rutas planificadas, sus estaciones y las estelas GPS. Los buses van encima, en el DOM. */
function prepararCapas(m: MapaLibre) {
  for (const id of ["seg-rutas", "seg-estaciones", "seg-trayectorias", "seg-telefonos"]) fijarDatos(m, id, coleccion([]));
  const raya: LineLayerSpecification["paint"] = { "line-color": ["get", "color"], "line-width": 3, "line-opacity": 0.9, "line-dasharray": RAYA };
  asegurarCapas(m, [
    // Una capa por fase de guiones: la raya de MapLibre no cambia por elemento.
    { id: "seg-rutas", type: "line", source: "seg-rutas", filter: ["==", ["get", "fase"], 0], paint: { ...raya, "line-opacity": 0.85 } },
    { id: "seg-rutas-corridas", type: "line", source: "seg-rutas", filter: ["!=", ["get", "fase"], 0], paint: { ...raya, "line-opacity": 0.85, "line-dasharray": RAYA_CORRIDA } },
    { id: "seg-estaciones", type: "circle", source: "seg-estaciones", paint: { "circle-radius": 3, "circle-color": ["case", ["get", "exacta"], ["get", "color"], BLANCO], "circle-stroke-color": ["get", "color"], "circle-stroke-width": 2 } },
    { id: "seg-trayectorias", type: "line", source: "seg-trayectorias", paint: raya },
    { id: "seg-telefonos", type: "line", source: "seg-telefonos", paint: raya },
  ]);
}

/** Suma la lectura GPS de cada bus a su trayectoria (una sola vez por lectura). */
function registrarTrayectorias(buses: BusEnRecorrido[]) {
  const vigentes = new Set<number>();
  for (const b of buses) {
    if (b.posicion.fuente !== "gps") continue;
    vigentes.add(b.salidaId);
    const t = trayectorias.get(b.salidaId) ?? { instante: -1, puntos: [] };
    trayectorias.set(b.salidaId, t);
    if (b.posicion.instante === t.instante) continue;
    t.instante = b.posicion.instante;
    const ultimo = t.puntos[t.puntos.length - 1];
    if (!ultimo || ultimo[0] !== b.posicion.lat || ultimo[1] !== b.posicion.lng) t.puntos.push([b.posicion.lat, b.posicion.lng]);
  }
  // La salida que ya no está en recorrido (o dejó de enviar GPS) pierde su trayectoria.
  for (const id of trayectorias.keys()) if (!vigentes.has(id)) trayectorias.delete(id);
}

function dibujarTrayectorias() {
  const m = mapa.value;
  if (!m || !listo.value) return;
  const lista = filtro.soloGps ? visibles.value.map((b) => linea(trayectorias.get(b.salidaId)?.puntos ?? [], { color: colorEmpresaEnMapa(mapaEl.value, b.empresaColor) })) : [];
  fijarDatos(m, "seg-trayectorias", lineas(lista));
}

/** Suma la lectura de cada teléfono de prueba a su estela; si empezó otra trayectoria, la estela vuelve a empezar. */
function registrarTelefonos(lista: TelefonoEnVivo[]) {
  const vigentes = new Set(lista.map((x) => x.dispositivo));
  for (const x of lista) {
    let e = estelas.get(x.dispositivo);
    if (!e || e.desde !== x.desde) {
      e = { desde: x.desde, instante: -1, puntos: [] };
      estelas.set(x.dispositivo, e);
    }
    if (x.posicion.instante === e.instante) continue;
    e.instante = x.posicion.instante;
    const ultimo = e.puntos[e.puntos.length - 1];
    if (!ultimo || ultimo[0] !== x.posicion.lat || ultimo[1] !== x.posicion.lng) e.puntos.push([x.posicion.lat, x.posicion.lng]);
  }
  for (const d of estelas.keys()) if (!vigentes.has(d)) estelas.delete(d);
}

/** Los teléfonos de prueba con su estela. Van aparte de los buses: sin empresa, no los afectan los filtros. */
function dibujarTelefonos() {
  const m = mapa.value;
  if (!m || !listo.value) return;
  fijarDatos(m, "seg-telefonos", lineas(telefonos.value.map((x) => linea(estelas.get(x.dispositivo)?.puntos ?? [], { color: COLOR_TELEFONO }))));
  const vigentes = new Set(telefonos.value.map((x) => x.dispositivo));
  for (const [d, marca] of marcadoresTelefono) {
    if (vigentes.has(d)) continue;
    marca.remove();
    marcadoresTelefono.delete(d);
  }
  for (const x of telefonos.value) {
    let marca = marcadoresTelefono.get(x.dispositivo);
    if (!marca) {
      const el = elementoBus(`Teléfono de prueba ${x.dispositivo}`);
      el.addEventListener("click", (e) => {
        e.stopPropagation();
        const actual = telefonos.value.find((t) => t.dispositivo === x.dispositivo);
        if (actual) enfocarTelefono(actual);
      });
      marca = new maplibregl.Marker({ element: el }).setLngLat(aLngLat([x.posicion.lat, x.posicion.lng])).addTo(m);
      marcadoresTelefono.set(x.dispositivo, marca);
    } else marca.setLngLat(aLngLat([x.posicion.lat, x.posicion.lng]));
    const el = marca.getElement();
    pintarBus(el, { color: COLOR_TELEFONO, rumbo: x.posicion.rumbo, quieto: x.posicion.estado !== "en_ruta" });
    // Encima de los buses.
    el.style.zIndex = "3";
  }
}

function enfocarTelefono(x: TelefonoEnVivo) {
  const m = mapa.value;
  if (m) m.flyTo({ center: aLngLat([x.posicion.lat, x.posicion.lng]), zoom: Math.max(m.getZoom(), 14), duration: 600 });
}

/** "Actualizar": borra lo dibujado y la trayectoria vuelve a empezar desde la lectura que llega. */
function reiniciarTrayectorias() {
  trayectorias.clear();
  estelas.clear();
  dibujarTrayectorias();
  dibujarTelefonos();
  void cargar(false);
}

function dibujarRutas() {
  const m = mapa.value;
  if (!m || !listo.value) return;
  const vistas = new Set<string>();
  const rutas: Array<ReturnType<typeof linea>> = [];
  const estaciones: Array<ReturnType<typeof punto>> = [];
  const chips = new Map<string, { clave: string; en: LatLng; texto: string }>();
  // Solo con GPS: el mapa muestra los buses y su trayectoria, no la ruta planificada.
  // Con un bus elegido solo se dibuja su ruta; si no, la de cada ruta una vez.
  const buses = filtro.soloGps ? [] : seleccionado.value ? [seleccionado.value] : visibles.value;
  for (const b of buses) {
    if (vistas.has(b.ruta)) continue;
    vistas.add(b.ruta);
    const color = colorEmpresaEnMapa(mapaEl.value, b.empresaColor);
    const estilo = estilos.value.get(b.ruta);
    rutas.push(linea(trazadoArqueado(b.trazado, estilo?.k ?? 0), { color, fase: estilo?.fase ?? 0 }));
    for (const e of b.estaciones) {
      const exacta = e.origen === "gps";
      estaciones.push(punto([e.lat, e.lng], { color, exacta, nombre: e.nombre, nota: ORIGEN_COORDENADA[e.origen] ?? "" }));
      // Una etiqueta por lugar, aunque lo compartan varias rutas.
      const clave = `${e.nombre}|${e.lat}|${e.lng}`;
      if (mostrarNombres.value && !chips.has(clave)) chips.set(clave, { clave, en: [e.lat, e.lng], texto: e.nombre });
    }
  }
  fijarDatos(m, "seg-rutas", lineas(rutas));
  fijarDatos(m, "seg-estaciones", coleccion(estaciones));
  etiquetas?.fijar([...chips.values()]);
}

function sincronizarBuses() {
  const m = mapa.value;
  if (!m || !listo.value) return;
  const ids = new Set(visibles.value.map((b) => b.salidaId));
  for (const [id, marca] of marcadores) {
    if (ids.has(id)) continue;
    marca.remove();
    marcadores.delete(id);
  }
  for (const b of visibles.value) {
    if (marcadores.has(b.salidaId)) continue;
    const p = estimadas.value.get(b.salidaId) ?? posicionEn(b, ahora.value);
    const el = elementoBus(`${b.origen} → ${b.destino} (${b.empresa})`);
    el.addEventListener("click", (e) => {
      e.stopPropagation();
      elegir(b.salidaId, false);
    });
    pintar(el, b, p, false);
    marcadores.set(b.salidaId, new maplibregl.Marker({ element: el }).setLngLat(aLngLat(posicionEnArco(b, p, arcoDe(b)))).addTo(m));
  }
}

/** Recalcula la posición de cada bus con el reloj y mueve su marcador. */
function animar() {
  ahora.value = Math.floor((Date.now() + desfaseMs) / 1000);
  const nuevas = new Map<number, PosicionEstimada>();
  for (const b of visibles.value) {
    const p = posicionEn(b, ahora.value);
    nuevas.set(b.salidaId, p);
    const marca = marcadores.get(b.salidaId);
    if (marca) {
      marca.setLngLat(aLngLat(posicionEnArco(b, p, arcoDe(b))));
      pintar(marca.getElement(), b, p, b.salidaId === seleccionadoId.value);
    }
  }
  estimadas.value = nuevas;
}

function enfocar(buses: BusEnRecorrido[], animar = true) {
  const m = mapa.value;
  if (!m || !listo.value) return;
  if (buses.length === 0) {
    // Sin buses, los teléfonos de prueba (si hay).
    const tel = telefonos.value.flatMap((x) => [[x.posicion.lat, x.posicion.lng] as LatLng, ...(estelas.get(x.dispositivo)?.puntos ?? [])]);
    encuadrar(m, tel, { margen: 40, maxZoom: 14, animar });
    return;
  }
  const puntos = filtro.soloGps ? buses.map((b) => [b.posicion.lat, b.posicion.lng] as LatLng).concat(buses.flatMap((b) => trayectorias.get(b.salidaId)?.puntos ?? [])) : buses.flatMap((b) => b.trazado);
  encuadrar(m, puntos, { margen: 40, maxZoom: 10, animar });
}

watch(mostrarNombres, dibujarRutas);

function alternarMaximizado() {
  maximizado.value = !maximizado.value;
  document.body.style.overflow = maximizado.value ? "hidden" : "";
}

const alTeclear = (ev: KeyboardEvent) => {
  if (ev.key === "Escape" && maximizado.value) alternarMaximizado();
};

function refrescarVista() {
  dibujarRutas();
  dibujarTrayectorias();
  sincronizarBuses();
  animar();
}

function elegir(id: number | null, centrar: boolean) {
  seleccionadoId.value = id === seleccionadoId.value && centrar ? null : id;
  refrescarVista();
  const b = seleccionado.value;
  const p = b ? estimadas.value.get(b.salidaId) : null;
  const m = mapa.value;
  if (centrar && b && p && m) m.flyTo({ center: aLngLat(posicionEnArco(b, p, arcoDe(b))), zoom: Math.max(m.getZoom(), 8), duration: 600 });
}

function alternarEmpresa(id: number) {
  filtro.empresaId = filtro.empresaId === id ? null : id;
  alCambiarEmpresa();
}

function alCambiarEmpresa() {
  filtro.salidaId = null;
  seleccionadoId.value = null;
  refrescarVista();
  enfocar(visibles.value);
}

function alCambiarFuente() {
  Object.assign(filtro, filtroVigente(datos.value?.buses ?? [], filtro));
  if (!visibles.value.some((b) => b.salidaId === seleccionadoId.value)) seleccionadoId.value = null;
  refrescarVista();
  enfocar(visibles.value);
}

function alCambiarSalida() {
  seleccionadoId.value = filtro.salidaId;
  refrescarVista();
  enfocar(visibles.value);
}

async function cargar(silencioso: boolean) {
  const mia = ++carga;
  cargando.value = !silencioso;
  try {
    const r = await fetchBusesEnRecorrido(silencioso);
    if (mia !== carga) return;
    const primera = datos.value === null;
    datos.value = r;
    registrarTrayectorias(r.buses);
    registrarTelefonos(r.telefonos ?? []);
    desfaseMs = r.generado * 1000 - Date.now();
    actualizado.value = r.generado;
    error.value = "";
    Object.assign(filtro, filtroVigente(r.buses, filtro));
    if (seleccionadoId.value !== null && !r.buses.some((b) => b.salidaId === seleccionadoId.value)) seleccionadoId.value = null;
    refrescarVista();
    dibujarTelefonos();
    if (primera) enfocar(visibles.value, false);
    void cargarLlegadas();
  } catch (e) {
    if (mia !== carga) return;
    error.value = e instanceof HttpError && e.status === 403 ? "No tiene permiso para ver las salidas (salida.ver)." : e instanceof Error ? e.message : String(e);
  } finally {
    if (mia === carga) cargando.value = false;
  }
}

/** Con la pestaña oculta ni se consulta ni se anima; al volver, se pone al día si ya tocaba. */
const pestanaVisible = () => document.visibilityState === "visible";
let ultimaConsulta = 0;
function consultar() {
  if (!pestanaVisible()) return;
  ultimaConsulta = Date.now();
  void cargar(true);
}
function alVolver() {
  if (!pestanaVisible()) return;
  animar();
  if (Date.now() - ultimaConsulta >= REFRESCO_MS) consultar();
}

onMounted(() => {
  window.addEventListener("keydown", alTeclear);
  document.addEventListener("visibilitychange", alVolver);
  ultimaConsulta = Date.now();
  void cargar(false);
  temporizador = setInterval(consultar, REFRESCO_MS);
  animacion = setInterval(() => pestanaVisible() && animar(), ANIMACION_MS);
});

onBeforeUnmount(() => {
  clearInterval(temporizador);
  clearInterval(animacion);
  window.removeEventListener("keydown", alTeclear);
  document.removeEventListener("visibilitychange", alVolver);
  document.body.style.overflow = "";
  for (const marca of [...marcadores.values(), ...marcadoresTelefono.values()]) marca.remove();
  marcadores.clear();
  marcadoresTelefono.clear();
  trayectorias.clear();
  estelas.clear();
});
</script>
