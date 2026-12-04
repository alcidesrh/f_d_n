<!--
  Tarifas sobre el mapa (MapLibre, `shared/mapa`, ADR-055). Solo se muestran los enclaves activos
  (la ruta sí pasa por sus paradas inactivas). Sin ruta: los enclaves, solo con su nombre; clic en uno y luego en otro los elige como origen y destino.
  Con una ruta: su trazo con las paradas, los enclaves que
  no están en ella se ocultan y, a medio camino de cada trayecto con tarifas,
  un indicador con su número (el del trayecto elegido sale aunque no tenga,
  para agregarle la primera). Clic en el indicador: diálogo con las tarifas
  editables en línea y el alta (`TarifasTrayectoDialog`); las casillas de
  empresa de ese diálogo filtran también los números. Reglas puras en
  `core/tarifa/mapa.ts` y `core/tarifa/edicion.ts`.
  Modo «Enclave tarifas»: sin ruta ni trayecto, los enclaves con su nombre; clic en uno
  lo pinta y pinta los enclaves con los que tiene tarifas, con una línea a cada uno y,
  sobre ella, el número de tarifas de cada sentido (clic: el mismo diálogo). Otro clic
  en el elegido limpia el mapa.
-->
<template>
  <div class="@container flex flex-col gap-4" :class="maximizado ? 'fixed inset-0 z-[900] overflow-auto bg-surface-0 p-3' : ''">
    <section class="flex flex-col gap-3">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <label class="flex w-full flex-col gap-1 @xl:w-[28rem]">
          <span class="text-xs font-medium text-muted-color">Ruta</span>
          <SelectorEntidad v-model="rutaId" entidad="Ruta" :disabled="modoEnclave" placeholder="Todos los enclaves" aria-label="Ruta" />
        </label>
        <label class="flex min-w-[12rem] flex-1 flex-col gap-1">
          <span class="text-xs font-medium text-muted-color">Origen</span>
          <SelectorEntidad v-model="origenId" entidad="Enclave" :disabled="modoEnclave" placeholder="Cualquiera" aria-label="Origen" />
        </label>
        <label class="flex min-w-[12rem] flex-1 flex-col gap-1">
          <span class="text-xs font-medium text-muted-color">Destino</span>
          <SelectorEntidad v-model="destinoId" entidad="Enclave" :disabled="modoEnclave" placeholder="Cualquiera" aria-label="Destino" />
        </label>
        <div class="flex items-center gap-2">
          <Button size="small" text rounded class="tap-target" :aria-label="maximizado ? 'Salir de pantalla completa' : 'Maximizar mapa'" :title="maximizado ? 'Salir de pantalla completa (Esc)' : 'Maximizar'" :aria-pressed="maximizado" @click="alternarMaximizado">
            <icon :name="maximizado ? 'fullscreen-exit' : 'fullscreen'" />
          </Button>
        </div>
      </div>
      <!-- Lo que hay sobre el mapa no cambia de alto al elegir: el mapa no salta en la página. -->
      <p class="m-0 min-h-[1lh] truncate text-xs text-muted-color" :title="avisoTrayecto" aria-live="polite">{{ avisoTrayecto }}</p>

      <div class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-color">
        <label class="flex cursor-pointer items-center gap-2">
          <ToggleSwitch v-model="mostrarNombres" input-id="nombres-tarifas" />
          <span>Nombres de enclaves</span>
        </label>
        <label class="flex cursor-pointer items-center gap-2">
          <ToggleSwitch v-model="modoEnclave" input-id="enclave-tarifas" />
          <span>Enclave tarifas</span>
        </label>
      </div>
    </section>

    <!-- La clase va en el envoltorio: Vue reescribiría el class del mapa y le borraría las clases de MapLibre. -->
    <div :class="maximizado ? 'mapa-maximizado flex min-h-0 flex-1 flex-col' : ''">
      <div ref="mapaEl" class="mapa-pantalla mapa-tarifas rounded-border border border-surface-200" role="application" aria-label="Mapa de tarifas" />
    </div>

    <!-- Debajo del mapa: al aparecer no lo desplazan. -->
    <Message v-if="error" severity="error" :closable="false">{{ error }}</Message>
    <Message v-else-if="sinUbicar.length" severity="warn" :closable="false">Sin ubicación en el mapa: {{ sinUbicar.join(", ") }}.</Message>

    <TarifasTrayectoDialog v-model:desmarcadas="desmarcadas" :trayecto="trayectoAbierto" :empresas="datos?.empresas ?? []" @cerrar="abierto = null" @cambio="recargar" />
  </div>
</template>

<script setup lang="ts">
import type { Map as MapaLibre, Marker } from "maplibre-gl";
import { fetchOpcionesRutas } from "@/core/ruta/api";
import type { Lugar } from "@/core/ruta/types";
import SelectorEntidad from "@/shared/entidad/SelectorEntidad.vue";
import { fetchTarifasDeEnclave, fetchTarifasDeRuta, fetchTarifasDeTrayecto } from "@/core/tarifa/api";
import { fraccionesEnEnclave, otroExtremo, puntoMedio, tarifasDeEmpresas, trayectosConIndicador, type RutaTarifasMapa } from "@/core/tarifa/mapa";
import { HttpError } from "@/core/http";
import { notify } from "@/core/notify";
import { BLANCO, Etiquetas, GRIS_LUGAR, alPulsar, asegurarCapas, colorPrimario, encuadrar, fijarDatos, globoAlPasar } from "@/shared/mapa/capas";
import { aLngLat, coleccion, linea, lineas, punto, type LatLng } from "@/shared/mapa/geo";
import { maplibregl } from "@/shared/mapa/maplibre";
import { useMapa } from "@/shared/mapa/useMapa";
import TarifasTrayectoDialog from "./TarifasTrayectoDialog.vue";

/** Relleno del enclave elegido como origen; el mismo ámbar del trayecto en la ruta. */
const COLOR_ORIGEN = "#f59e0b";
/** Modo «Enclave tarifas»: relleno de los enclaves con los que el elegido tiene tarifas. */
const COLOR_ENLACE = "#14b8a6";

const mapaEl = ref<HTMLElement | null>(null);
let etiquetas: Etiquetas | null = null;
let indicadores: Marker[] = [];
let carga = 0;
// Sin teclado: pulsar el mapa no le da el foco (el navegador desplazaría la página y se perdería el clic en un indicador).
const { mapa, listo } = useMapa(
  mapaEl,
  (m) => {
    etiquetas = new Etiquetas(m);
    prepararCapas(m);
    // Clic en un enclave o en una parada: lo elige como origen o destino.
    alPulsar(m, "tarifas-lugares", (p) => (modoEnclave.value ? alternarEnclave(Number(p.id)) : elegirEnclave(Number(p.id))));
    alPulsar(m, "tarifas-paradas", (p) => elegirEnclave(Number(p.enclaveId)));
    // Sin los chips, el nombre del enclave al pasar el cursor.
    globoAlPasar(m, "tarifas-lugares", (p) => (mostrarNombres.value ? null : escapar(String(p.nombre ?? ""))));
    dibujarTodo();
    enfocar(false, 1);
  },
  { teclado: false },
);

const lugares = ref<Lugar[]>([]);
const rutaId = ref<number | null>(null);
const origenId = ref<number | null>(null);
const destinoId = ref<number | null>(null);
const datos = ref<RutaTarifasMapa | null>(null);
/** Modo «Enclave tarifas» y el enclave elegido en él. */
const modoEnclave = ref(false);
const enclaveId = ref<number | null>(null);
const avisoTrayecto = computed(() => {
  if (modoEnclave.value) {
    if (enclaveId.value === null) return "Clic en un enclave para ver con cuáles tiene tarifas.";
    if (!datos.value) return "";
    const n = enlazados.value.size;
    const nombre = datos.value.ruta.nombre;
    return n === 0 ? `${nombre} no tiene tarifas con ningún enclave (de las empresas marcadas).` : `${nombre}: tarifas con ${n} ${n === 1 ? "enclave" : "enclaves"}. Clic en el número para verlas; otro clic en ${nombre} limpia el mapa.`;
  }
  const ambos = origenId.value !== null && destinoId.value !== null;
  if (ambos && origenId.value === destinoId.value) return "El origen y el destino son el mismo enclave.";
  if (rutaId.value !== null) {
    if (ambos && datos.value && trayectosVista.value.length === 0) return "Esta ruta no tiene un trayecto de ese origen a ese destino (el origen va antes que el destino).";
    return "";
  }
  if ((origenId.value === null) !== (destinoId.value === null)) return "Elija también el otro extremo para ver el trayecto.";
  return "";
});
const error = ref("");
const mostrarNombres = ref(false);
const maximizado = ref(false);
/** Empresas desmarcadas en la lista de tarifas (vacío = todas): también cuentan para los números del mapa. */
const desmarcadas = ref<number[]>([]);
/** Trayecto cuyo diálogo de tarifas está abierto (su id). */
const abierto = ref<number | null>(null);
const trayectoAbierto = computed(() => (abierto.value === null ? null : (datos.value?.trayectos.find((t) => t.id === abierto.value) ?? null)));

/** Pantalla completa: cubre la ventana y bloquea el scroll de la página detrás. */
function alternarMaximizado() {
  maximizado.value = !maximizado.value;
  document.body.style.overflow = maximizado.value ? "hidden" : "";
}

const alTeclear = (ev: KeyboardEvent) => {
  if (ev.key === "Escape" && maximizado.value) alternarMaximizado();
};

/** Con una ruta y origen + destino elegidos, solo el trayecto entre ellos (en el orden de la ruta). */
const trayectosVista = computed(() => {
  const todos = datos.value?.trayectos ?? [];
  if (rutaId.value === null || origenId.value === null || destinoId.value === null) return todos;
  const desde = indiceParada(origenId.value);
  const hasta = indiceParada(destinoId.value);
  return todos.filter((t) => t.desde === desde && t.hasta === hasta);
});

/**
 * Los trayectos con indicador, con solo las tarifas de las empresas marcadas.
 * Con origen y destino elegidos, el de ese par sale aunque no tenga tarifas.
 */
const trayectosIndicados = computed(() => {
  const empresas = datos.value?.empresas ?? [];
  const filtrados = trayectosVista.value.map((t) => ({ ...t, tarifas: tarifasDeEmpresas(t.tarifas, empresas, desmarcadas.value) }));
  return trayectosConIndicador(filtrados, origenId.value !== null && destinoId.value !== null);
});

/** Modo «Enclave tarifas»: los enclaves (ids) con los que el elegido tiene tarifas a la vista. */
const enlazados = computed(() => {
  const paradas = datos.value?.ruta.paradas ?? [];
  return new Set(modoEnclave.value ? trayectosIndicados.value.map((t) => paradas[otroExtremo(t)]!.enclaveId) : []);
});

/** Posición del enclave en la ruta cargada; -1 si no está. */
function indiceParada(enclaveId: number): number {
  return datos.value?.ruta.paradas.findIndex((p) => p.enclaveId === enclaveId) ?? -1;
}
const sinUbicar = computed(() => (datos.value?.ruta.paradas ?? []).filter((p) => p.activo && (p.latitud === null || p.longitud === null)).map((p) => p.nombre));

/** Lo que se dibuja como punto: enclaves activos con ubicación. */
const enMapa = <T extends { latitud: number | null; longitud: number | null; activo: boolean }>(x: T[]) => x.filter((l) => l.activo && l.latitud !== null && l.longitud !== null);

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Fuentes vacías y capas: enclaves abajo, encima la ruta, el trayecto elegido y las paradas. */
function prepararCapas(m: MapaLibre) {
  for (const id of ["tarifas-lugares", "tarifas-linea", "tarifas-tramo", "tarifas-paradas"]) fijarDatos(m, id, coleccion([]));
  // El círculo crece con el zoom, de 5 px a 16 px (las puntas de la ruta, 2 px más); el borde de 2 px va por fuera.
  asegurarCapas(m, [
    {
      id: "tarifas-lugares",
      type: "circle",
      source: "tarifas-lugares",
      paint: { "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, 4, 16, 15], "circle-color": ["get", "relleno"], "circle-stroke-color": GRIS_LUGAR, "circle-stroke-width": 2 },
    },
    { id: "tarifas-linea", type: "line", source: "tarifas-linea", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": ["get", "color"], "line-width": 3, "line-opacity": 0.85 } },
    { id: "tarifas-tramo", type: "line", source: "tarifas-tramo", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": COLOR_ORIGEN, "line-width": 6, "line-opacity": 0.95 } },
    {
      id: "tarifas-paradas",
      type: "circle",
      source: "tarifas-paradas",
      paint: {
        "circle-radius": ["interpolate", ["linear"], ["zoom"], 5, ["case", ["get", "punta"], 6, 4], 16, ["case", ["get", "punta"], 17, 15]],
        "circle-color": ["case", ["get", "origen"], COLOR_ORIGEN, ["get", "punta"], ["get", "color"], BLANCO],
        "circle-stroke-color": ["get", "color"],
        "circle-stroke-width": 2,
      },
    },
  ]);
}

function dibujarTodo() {
  dibujarEnclaves();
  dibujarRuta();
  dibujarTarifas();
}

/** Sin ruta: los enclaves activos con ubicación. Con ruta: se ocultan. */
function dibujarEnclaves() {
  const m = mapa.value;
  if (!m || !listo.value) return;
  // Con una ruta se ocultan; con un trayecto siguen, para elegir otro destino (u origen) con clics.
  const ubicados = rutaId.value !== null ? [] : enMapa(lugares.value);
  const elegido = modoEnclave.value ? enclaveId.value : origenId.value;
  const relleno = (id: number) => (id === elegido ? COLOR_ORIGEN : enlazados.value.has(id) ? COLOR_ENLACE : BLANCO);
  fijarDatos(m, "tarifas-lugares", coleccion(ubicados.map((l) => punto([l.latitud!, l.longitud!], { id: l.id, nombre: l.nombre, relleno: relleno(l.id) }))));
  etiquetarse();
}

/** Los chips con el nombre: de los enclaves sin ruta o de las paradas con ella. */
function etiquetarse() {
  if (!etiquetas) return;
  // En el modo «Enclave tarifas», con uno elegido, solo él y sus enlazados llevan nombre (aunque se muestren los de todos).
  const conNombre = (id: number) => (modoEnclave.value && enclaveId.value !== null ? id === enclaveId.value || enlazados.value.has(id) : mostrarNombres.value);
  if (rutaId.value === null) return etiquetas.fijar(enMapa(lugares.value).filter((l) => conNombre(l.id)).map((l) => ({ clave: `l${l.id}`, en: [l.latitud!, l.longitud!] as LatLng, texto: l.nombre })));
  if (!mostrarNombres.value) return etiquetas.limpiar();
  const lista = rutaId.value !== null ? enMapa(datos.value?.ruta.paradas ?? []).map((p) => ({ clave: `p${p.enclaveId}`, en: [p.latitud!, p.longitud!] as LatLng, texto: p.nombre })) : enMapa(lugares.value).map((l) => ({ clave: `l${l.id}`, en: [l.latitud!, l.longitud!] as LatLng, texto: l.nombre }));
  etiquetas.fijar(lista);
}

/**
 * Clic en un enclave sin ruta: el primero es el origen, el segundo el destino
 * (igual que elegirlos en los selectores). Clic en el origen lo quita.
 */
function elegirEnclave(id: number) {
  if (origenId.value === null) {
    origenId.value = id;
    destinoId.value = null;
  } else if (origenId.value === id) {
    // Quitar el origen; si hay destino, pasa a ser el origen.
    origenId.value = destinoId.value;
    destinoId.value = null;
  } else destinoId.value = id;
}

/** Modo «Enclave tarifas»: clic en un enclave lo elige; otro clic en el elegido limpia el mapa. */
function alternarEnclave(id: number) {
  enclaveId.value = enclaveId.value === id ? null : id;
}

/** Trazo de la ruta con sus paradas (las que tienen ubicación; el punto, solo de las activas). */
function dibujarRuta() {
  const m = mapa.value;
  if (!m || !listo.value) return;
  const color = colorPrimario(mapaEl.value);
  if (modoEnclave.value) return dibujarEnlaces(color);
  const paradas = (datos.value?.ruta.paradas ?? []).filter((p) => p.latitud !== null && p.longitud !== null);
  fijarDatos(m, "tarifas-linea", lineas([linea(paradas.map((p) => [p.latitud!, p.longitud!]), { color })]));
  // Con una ruta, el trayecto origen→destino va por su mismo trazo, en otro color.
  const io = indiceParada(origenId.value ?? -1);
  const id = indiceParada(destinoId.value ?? -1);
  const tramo =
    datos.value && rutaId.value !== null && io !== -1 && id !== -1 && io < id
      ? datos.value.ruta.paradas
          .slice(io, id + 1)
          .filter((p) => p.latitud !== null && p.longitud !== null)
          .map((p) => [p.latitud!, p.longitud!] as LatLng)
      : [];
  fijarDatos(m, "tarifas-tramo", lineas([linea(tramo)]));
  fijarDatos(m, "tarifas-paradas", coleccion(paradas.flatMap((p, i) => (p.activo ? [punto([p.latitud!, p.longitud!], { enclaveId: p.enclaveId, nombre: p.nombre, color, punta: i === 0 || i === paradas.length - 1, origen: p.enclaveId === origenId.value })] : []))));
  etiquetarse();
}

/** Modo «Enclave tarifas»: una línea del elegido a cada enclave con el que tiene tarifas; sin paradas (los puntos son los enclaves). */
function dibujarEnlaces(color: string) {
  const m = mapa.value!;
  const paradas = datos.value?.ruta.paradas ?? [];
  const elegido = paradas[0];
  const ubicada = (p: (typeof paradas)[number] | undefined) => p !== undefined && p.latitud !== null && p.longitud !== null;
  const otros = ubicada(elegido) ? paradas.slice(1).filter((p) => ubicada(p) && enlazados.value.has(p.enclaveId)) : [];
  fijarDatos(m, "tarifas-linea", lineas(otros.map((p) => linea([[elegido!.latitud!, elegido!.longitud!], [p.latitud!, p.longitud!]], { color }))));
  fijarDatos(m, "tarifas-tramo", coleccion([]));
  fijarDatos(m, "tarifas-paradas", coleccion([]));
}

/** Modo «Enclave tarifas»: el punto a `f` del camino entre el elegido (`paradas[0]`) y la parada `i`. */
function puntoEnEnlace(paradas: RutaTarifasMapa["ruta"]["paradas"], i: number, f: number): LatLng | null {
  const a = paradas[0];
  const b = paradas[i];
  if (!a || !b || a.latitud === null || a.longitud === null || b.latitud === null || b.longitud === null) return null;
  return [a.latitud + (b.latitud - a.latitud) * f, a.longitud + (b.longitud - a.longitud) * f];
}

/** Un indicador por trayecto con tarifas (o el elegido), a medio camino de su tramo de la ruta. */
function dibujarTarifas() {
  for (const i of indicadores) i.remove();
  indicadores = [];
  const m = mapa.value;
  if (!m || !listo.value || !datos.value) return;
  const paradas = datos.value.ruta.paradas;
  const fracciones = modoEnclave.value ? fraccionesEnEnclave(trayectosIndicados.value) : null;
  for (const t of trayectosIndicados.value) {
    const en = fracciones ? puntoEnEnlace(paradas, otroExtremo(t), fracciones.get(t.id)!) : puntoMedio(paradas, t.desde, t.hasta);
    if (!en) continue;
    const n = t.tarifas.length;
    const etiqueta = `${t.origen} → ${t.destino}: ${n === 0 ? "sin tarifas" : `${n} ${n === 1 ? "tarifa" : "tarifas"}`}`;
    const boton = document.createElement("button");
    boton.type = "button";
    boton.className = "mapa-boton tarifa-indicador__boton";
    boton.textContent = String(n);
    boton.title = etiqueta;
    boton.setAttribute("aria-label", etiqueta);
    // Encima de los chips con nombres.
    boton.style.zIndex = "3";
    // Al pulsar, el foco haría que el navegador desplace la página (y el clic se pierde): el ratón no enfoca el botón.
    boton.addEventListener("mousedown", (e) => e.preventDefault());
    boton.addEventListener("click", (e) => {
      // El clic no sigue al mapa: elegiría la parada que quede debajo.
      e.stopPropagation();
      abierto.value = t.id;
    });
    indicadores.push(new maplibregl.Marker({ element: boton }).setLngLat(aLngLat(en)).addTo(m));
  }
}

/**
 * Encuadra lo que se ve y acerca `acercar` pasos más (al abrir, uno: como un
 * clic en «+», los enclaves se ven más grandes aunque alguno quede fuera).
 */
function enfocar(animar = true, acercar = 0) {
  const m = mapa.value;
  if (!m || !listo.value) return;
  const puntos: LatLng[] = datos.value ? datos.value.ruta.paradas.filter((p) => p.latitud !== null && p.longitud !== null).map((p) => [p.latitud!, p.longitud!]) : enMapa(lugares.value).map((l) => [l.latitud!, l.longitud!]);
  encuadrar(m, puntos, { margen: 40, maxZoom: 10, animar });
  if (acercar) m.setZoom(m.getZoom() + acercar);
}

/** Lo que se ve: una ruta, un trayecto origen→destino, un enclave con sus tarifas o los enclaves. */
let vistaActual = "";
async function cargarVista() {
  const origen = origenId.value;
  const destino = destinoId.value;
  let clave = "enclaves";
  if (modoEnclave.value) clave = enclaveId.value === null ? "enclaves" : `enclave:${enclaveId.value}`;
  else if (rutaId.value !== null) clave = `ruta:${rutaId.value}`;
  else if (origen !== null && destino !== null && origen !== destino) clave = `trayecto:${origen}-${destino}`;
  if (clave === vistaActual) return;
  vistaActual = clave;

  const mia = ++carga;
  error.value = "";
  datos.value = null;
  if (clave !== "enclaves") {
    try {
      const r = await pedirVista();
      if (mia !== carga) return;
      datos.value = r;
    } catch (e) {
      if (mia !== carga) return;
      error.value = mensajeError(e);
    }
  }
  dibujarTodo();
}

/** Las tarifas de lo que se ve: la ruta o el trayecto origen→destino. */
const pedirVista = () => (modoEnclave.value ? fetchTarifasDeEnclave(enclaveId.value!) : rutaId.value !== null ? fetchTarifasDeRuta(rutaId.value) : fetchTarifasDeTrayecto(origenId.value!, destinoId.value!));

const mensajeError = (e: unknown) => (e instanceof HttpError && e.status === 403 ? "No tiene permiso para ver las tarifas (salida.ver)." : e instanceof Error ? e.message : String(e));

/** Tras crear, cambiar o borrar una tarifa: lee de nuevo lo que se ve sin vaciar el mapa (el diálogo sigue abierto). */
async function recargar() {
  if (vistaActual === "enclaves") return;
  const mia = ++carga;
  try {
    const r = await pedirVista();
    if (mia === carga) datos.value = r;
  } catch (e) {
    if (mia === carga) notify.error(mensajeError(e));
  }
}

/** Elegir una ruta quita origen y destino; elegir origen o destino quita la ruta. */
watch(rutaId, (id) => {
  if (id !== null) {
    origenId.value = null;
    destinoId.value = null;
  }
  void cargarVista();
});
watch([origenId, destinoId], () => {
  // El origen se marca con su color, así que cada cambio redibuja los enclaves y la ruta.
  dibujarEnclaves();
  dibujarRuta();
  // Con una ruta, el trayecto sale de sus paradas: no hay nada que pedir al servidor.
  if (rutaId.value === null) void cargarVista();
});
/** Entrar o salir del modo «Enclave tarifas» limpia los selectores y el mapa; al entrar se muestran los nombres. */
watch(modoEnclave, (activo) => {
  rutaId.value = null;
  origenId.value = null;
  destinoId.value = null;
  enclaveId.value = null;
  if (activo) mostrarNombres.value = true;
  void cargarVista();
});
watch(enclaveId, () => void cargarVista());
watch(trayectosIndicados, dibujarTarifas);
// Con otras empresas marcadas cambian los enclaves enlazados: sus colores, líneas y nombres.
watch(enlazados, () => {
  dibujarEnclaves();
  dibujarRuta();
});
watch(mostrarNombres, dibujarTodo);

onMounted(async () => {
  window.addEventListener("keydown", alTeclear);
  try {
    // Los enclaves activos con coordenadas se dibujan en el mapa (no son un filtro).
    lugares.value = (await fetchOpcionesRutas()).lugares;
    dibujarEnclaves();
    enfocar(false, 1);
  } catch (e) {
    error.value = mensajeError(e);
  }
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", alTeclear);
  document.body.style.overflow = "";
  for (const i of indicadores) i.remove();
  indicadores = [];
});
</script>

<style scoped>
.mapa-tarifas {
  --mapa-alto: clamp(24rem, 66dvh, 46rem);
}
</style>

<!-- Sin `scoped`: el indicador se arma con `document.createElement` sobre el mapa (sin scope id). -->
<style>
.tarifa-indicador__boton {
  display: grid;
  place-items: center;
  width: 26px;
  height: 26px;
  padding: 0;
  border-radius: 999px;
  background: var(--p-primary-color);
  color: var(--p-primary-contrast-color);
  border: 2px solid #fff;
  box-shadow: 0 1px 6px rgb(0 0 0 / 0.4);
  font-size: 12px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  cursor: pointer;
}
</style>
