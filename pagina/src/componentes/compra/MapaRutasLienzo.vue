<!--
  El mapa de MapLibre de `MapaRutas` (chunk aparte: MapLibre, el worker y el
  mapa base). Dibuja la `vista` que le dan: la red de fondo, encima cada camino
  con su color y un borde blanco (corridos a uno y otro lado donde comparten
  carretera, para que se vean todos), los puntos y las etiquetas, que no se pisan
  (`EtiquetasMapa`). Al pasar el puntero por una ruta o un punto (o al tocarlo),
  su nombre y, si hay varias rutas, esa sola (las demás y sus etiquetas se
  ocultan). Las rutas de hoy se encuadran con el mapa girado (hasta 45°) cuando
  así se ven bastante más grandes (`mejorEncuadre`); la brújula sale solo entonces
  y, al tocarla, el mapa vuelve al norte encuadrado y ya no se gira solo. Mapa
  base propio en `/mapas/` (ADR-055) o fondo liso si no está preparado. Para no
  pedir de más: zoom acotado al país, el cliente no lo rota ni inclina, y gestos
  cooperativos (la rueda y un dedo siguen moviendo la página).
-->
<template>
  <!-- `h-full`: MapLibre le pone `position: relative` al contenedor (un `absolute inset-0` quedaría en 0). -->
  <div ref="contenedor" class="h-full w-full" />
</template>

<script setup lang="ts">
import type { AddLayerObject, Map as MapaLibre, MapMouseEvent } from "maplibre-gl";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { asegurarCapas, encuadrar, fijarDatos } from "@/shared/mapa/capas";
import { estiloBase } from "@/shared/mapa/estilo";
import { aLngLat, coleccion, lineas, linea, punto, type LatLng } from "@/shared/mapa/geo";
import { cargarManifiesto } from "@/shared/mapa/manifiesto";
import { maplibregl } from "@/shared/mapa/maplibre";
import { EtiquetasMapa } from "@/etiquetasMapa";
import { mejorEncuadre, type Vista } from "@/mapaRutas";
import { nombreCorto } from "@/recorrido";

const props = defineProps<{ vista: Vista }>();
const { t } = useI18n();

const contenedor = ref<HTMLElement | null>(null);
let mapa: MapaLibre | null = null;
let etiquetas: EtiquetasMapa | null = null;
let listo = false;
let observador: ResizeObserver | undefined;
/** Las rutas de hoy se giran solas hasta que el cliente endereza el mapa con la brújula. */
let girarSolo = true;

const MARCA = "#1d4ed8";
/** Borde del origen del viaje y de donde empiezan o terminan varias rutas: oscuro. */
const ORIGEN = "#0f172a";
/** Px entre los carriles de caminos que comparten carretera (el ancho de la línea y un poco de borde). */
const PASO_CARRIL = 3.5;

const CAPAS: AddLayerObject[] = [
  { id: "red", type: "line", source: "red", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": MARCA, "line-width": 2, "line-dasharray": [2, 2], "line-opacity": ["case", ["boolean", ["get", "fondo"], false], 0.25, 0.75] } },
  // Debajo de todos los caminos: el borde blanco los separa entre sí y del mapa base.
  {
    id: "caminos-borde",
    type: "line",
    source: "caminos",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#ffffff", "line-width": ["+", ["get", "ancho"], 2.5], "line-offset": ["get", "corrimiento"], "line-opacity": 0.9 },
  },
  {
    id: "caminos",
    type: "line",
    source: "caminos",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["get", "color"], "line-width": ["get", "ancho"], "line-offset": ["get", "corrimiento"] },
  },
  {
    id: "puntos",
    type: "circle",
    source: "puntos",
    paint: {
      "circle-radius": ["case", ["boolean", ["get", "extremo"], false], 6, 3.5],
      "circle-color": "#ffffff",
      "circle-stroke-width": ["case", ["boolean", ["get", "extremo"], false], 3, 2],
      "circle-stroke-color": ["get", "color"],
    },
  },
];

/** Corrimiento en px de un carril: 0 al centro, luego uno a cada lado. */
const corrimiento = (carril: number) => (carril % 2 ? 1 : -1) * Math.ceil(carril / 2) * PASO_CARRIL;

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Lo resaltado al pasar el puntero: las claves de sus caminos; null, nada. */
let resaltado: string[] | null = null;

/** Solo esos caminos, sus puntos y sus etiquetas (null: todo). `siempre`, aunque ya esté así: al redibujar, los filtros son de la vista anterior. */
function resaltar(claves: string[] | null, siempre = false) {
  const m = mapa;
  const v = props.vista;
  if (!m || !listo || v.caminos.length < 2) claves = null;
  if (!siempre && String(claves) === String(resaltado)) return;
  resaltado = claves;
  if (!m || !listo) return;
  const filtro = claves ? ["in", ["get", "clave"], ["literal", claves]] : null;
  m.setFilter("caminos", filtro as never);
  m.setFilter("caminos-borde", filtro as never);
  const enclaves = claves ? new Set(v.caminos.filter((c) => claves!.includes(c.clave)).flatMap((c) => c.enclaves.map(String))) : null;
  m.setFilter("puntos", (enclaves ? ["in", ["get", "id"], ["literal", [...enclaves]]] : null) as never);
  etiquetas?.solo(enclaves);
}

/** Los caminos que tocan un enclave (por la etiqueta o el punto). */
const caminosDe = (id: string) => props.vista.caminos.filter((c) => c.enclaves.some((e) => String(e) === id)).map((c) => c.clave);

function dibujar(animar: boolean) {
  const m = mapa;
  if (!m || !listo) return;
  const v = props.vista;
  // Un camino solo (la trayectoria del viaje), más grueso; varios, más finos: van juntos por la misma carretera.
  const ancho = v.hoy || v.caminos.length > 1 ? 2.5 : 4.5;
  fijarDatos(m, "red", lineas(v.red.map((l) => linea(l, { fondo: v.extremos.length > 0 }))));
  fijarDatos(
    m,
    "caminos",
    lineas(v.caminos.flatMap((c) => c.lineas.map((l) => linea(l, { clave: c.clave, color: c.color, ancho, corrimiento: corrimiento(c.carril), nombre: c.nombre })))),
  );
  // Cada punto con el color del único camino que lo toca; el origen del viaje y donde se juntan varios, oscuros.
  const tocan = new Map<number, string[]>();
  for (const c of v.caminos) for (const id of new Set(c.enclaves)) tocan.set(id, [...(tocan.get(id) ?? []), c.color]);
  const extremos = new Set(v.extremos.map((e) => e.id));
  const origen = v.hoy ? null : v.extremos[0]?.id;
  const color = (id: number) => {
    const colores = tocan.get(id) ?? [];
    return id !== origen && colores.length === 1 ? colores[0]! : colores.length ? ORIGEN : MARCA;
  };
  fijarDatos(m, "puntos", coleccion(v.puntos.map((e) => punto([e.lat, e.lng], { id: String(e.id), nombre: e.nombre, extremo: extremos.has(e.id), color: color(e.id) }))));
  asegurarCapas(m, CAPAS);
  // Las rutas, discontinuas.
  m.setPaintProperty("caminos", "line-dasharray", [2, 1.5]);
  etiquetas?.fijar([
    ...v.extremos.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: nombreCorto(e.nombre) })),
    ...v.intermedios.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: nombreCorto(e.nombre), parada: true })),
  ]);

  resaltar(null, true);
  encuadrarVista(animar);
}

/** Las rutas de hoy, giradas si así se ven más grandes; el resto (o ya enderezado por el cliente), con el norte arriba. */
function encuadrarVista(animar: boolean) {
  const m = mapa;
  if (!m || !listo) return;
  const v = props.vista;
  const encuadre: LatLng[] = v.caminos.length ? v.caminos.flatMap((c) => c.lineas.flat()) : v.extremos.length ? v.extremos.map((e) => [e.lat, e.lng] as LatLng) : v.red.flat();
  const { clientWidth: w, clientHeight: h } = m.getContainer();
  const margen = Math.max(0, Math.min(40, Math.floor(w / 4), Math.floor(h / 4)));
  const girado = v.hoy && girarSolo ? mejorEncuadre(encuadre, w, h, margen) : null;
  if (girado && girado.giro !== 0) {
    const camara = { center: aLngLat(girado.centro), zoom: girado.zoom, bearing: girado.giro };
    if (animar) m.easeTo({ ...camara, duration: 500 });
    else m.jumpTo(camara);
  } else encuadrar(m, encuadre, { margen: 40, maxZoom: 10, animar });
}

/** El nombre de lo que está bajo el puntero (un punto antes que una ruta), en un globo. */
function globoAlPasar(m: MapaLibre) {
  const globo = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "mapa-globo", offset: 10, maxWidth: "18rem" });
  const mostrar = (e: MapMouseEvent) => {
    // Sobre una etiqueta manda ella (`EtiquetasMapa`).
    if ((e.originalEvent.target as Element | null)?.closest?.(".mapa-etiqueta")) return;
    const { x, y } = e.point;
    const f = m
      .queryRenderedFeatures(
        [
          [x - 5, y - 5],
          [x + 5, y + 5],
        ],
        { layers: ["puntos", "caminos"] },
      )
      .find((f) => f.properties?.nombre);
    m.getCanvas().style.cursor = f ? "pointer" : "";
    resaltar(!f ? null : f.layer.id === "caminos" ? [String(f.properties.clave)] : caminosDe(String(f.properties.id)));
    if (!f) return void globo.remove();
    const en = f.geometry.type === "Point" ? (f.geometry.coordinates as [number, number]) : e.lngLat;
    globo.setLngLat(en).setHTML(escapar(String(f.properties.nombre))).addTo(m);
  };
  m.on("mousemove", mostrar);
  m.on("click", mostrar);
  m.on("mouseout", () => {
    globo.remove();
    resaltar(null);
  });
}

/**
 * La brújula de MapLibre, solo con el mapa girado (`mapa-girado`). Tocarla lo endereza
 * y lo encuadra con el norte arriba, ya para siempre; arrastrarla no lo gira (el
 * cliente no lo rota). Los eventos se toman en el grupo de botones, antes de que
 * lleguen a ella.
 */
function brujula(m: MapaLibre) {
  const el = m.getContainer();
  const grupo = el.querySelector(".maplibregl-ctrl-compass")?.parentElement;
  const enBrujula = (e: Event) => e.target instanceof Element && !!e.target.closest(".maplibregl-ctrl-compass");
  for (const tipo of ["mousedown", "touchstart"]) grupo?.addEventListener(tipo, (e) => enBrujula(e) && e.stopPropagation(), { capture: true, passive: true });
  grupo?.addEventListener(
    "click",
    (e) => {
      if (!enBrujula(e)) return;
      e.stopPropagation();
      girarSolo = false;
      encuadrarVista(true);
    },
    { capture: true },
  );
  const marcar = () => el.classList.toggle("mapa-girado", Math.abs(m.getBearing()) > 0.5);
  m.on("rotate", marcar);
  marcar();
}

onMounted(async () => {
  const manifiesto = await cargarManifiesto();
  const el = contenedor.value;
  if (!el) return;
  try {
    mapa = new maplibregl.Map({
      container: el,
      style: estiloBase(manifiesto, "light", location.origin),
      center: [-90.25, 15.45],
      zoom: 6,
      minZoom: 4,
      maxZoom: 13,
      // Centroamérica y el sur de México: no se pasea por el mundo (holgado, para que en un mapa
      // ancho y bajo quepa todo el país al encuadrar).
      maxBounds: [
        [-100, 9],
        [-80, 23],
      ],
      cooperativeGestures: true,
      dragRotate: false,
      pitchWithRotate: false,
      touchPitch: false,
      maxPitch: 0,
      renderWorldCopies: false,
      fadeDuration: 0,
      pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
      attributionControl: { compact: true },
      locale: {
        "NavigationControl.ZoomIn": t("mapa.acercar"),
        "NavigationControl.ZoomOut": t("mapa.alejar"),
        "NavigationControl.ResetBearing": t("mapa.norte"),
        "CooperativeGesturesHandler.MobileHelpText": t("mapa.gestosMovil"),
        "CooperativeGesturesHandler.WindowsHelpText": t("mapa.gestosWindows"),
        "CooperativeGesturesHandler.MacHelpText": t("mapa.gestosMac"),
      },
    });
  } catch {
    const aviso = document.createElement("p");
    aviso.className = "m-0 grid h-full place-items-center p-4 text-center text-sm text-muted-color";
    aviso.textContent = t("mapa.sinWebgl");
    el.append(aviso);
    return;
  }
  mapa.touchZoomRotate.disableRotation();
  mapa.keyboard.disableRotation();
  mapa.addControl(new maplibregl.NavigationControl({ showCompass: true, visualizePitch: false }), "top-left");
  brujula(mapa);
  etiquetas = new EtiquetasMapa(mapa, (clave) => resaltar(clave === null ? null : caminosDe(clave)));
  mapa.once("load", () => {
    listo = true;
    dibujar(false);
    globoAlPasar(mapa!);
  });
  // El alto cambia al elegir el viaje (y con la ventana): se ajusta y se vuelve a encuadrar.
  observador = new ResizeObserver(() => {
    mapa?.resize();
    dibujar(false);
  });
  observador.observe(el);
});

watch(
  () => props.vista,
  () => dibujar(true),
);

onBeforeUnmount(() => {
  observador?.disconnect();
  mapa?.remove();
  mapa = null;
});
</script>

<style>
/* La brújula de MapLibre, solo con el mapa girado (`brujula`). */
.maplibregl-map:not(.mapa-girado) .maplibregl-ctrl-compass {
  display: none;
}
/* Etiquetas del mapa de rutas (`EtiquetasMapa`), DOM creado fuera de Vue: estilos globales. El chip va
   a la derecha de su punto o, con `--izquierda`, a la izquierda (la saeta cambia de lado); arriba o
   abajo, centrado y sin saeta. */
.mapa-etiqueta {
  width: 0;
  height: 0;
}
.mapa-etiqueta > .mapa-chip {
  position: absolute;
  /* Al pasar por el nombre se resalta su ruta. */
  pointer-events: auto;
  cursor: pointer;
  top: 0;
  left: 9px;
  transform: translateY(-50%);
}
.mapa-etiqueta > .mapa-chip--izquierda {
  left: auto;
  right: 9px;
}
.mapa-etiqueta > .mapa-chip--arriba,
.mapa-etiqueta > .mapa-chip--abajo {
  left: 0;
  top: -8px;
  transform: translate(-50%, -100%);
}
.mapa-etiqueta > .mapa-chip--abajo {
  top: 8px;
  transform: translate(-50%, 0);
}
.mapa-etiqueta > .mapa-chip--arriba::before,
.mapa-etiqueta > .mapa-chip--abajo::before {
  display: none;
}
.mapa-etiqueta > .mapa-chip--izquierda::before {
  left: auto;
  right: -5px;
  border-right-width: 0;
  border-left-width: 5px;
  border-right-color: transparent;
  border-left-color: var(--p-slate-800);
}
/* Las paradas de en medio del viaje: chip claro, que no compite con las puntas. */
.mapa-etiqueta > .mapa-chip--parada {
  color: var(--p-slate-700);
  background: #ffffff;
  font-weight: 600;
  box-shadow: 0 0 0 1px rgb(15 23 42 / 0.18);
}
.mapa-etiqueta > .mapa-chip--parada::before {
  border-right-color: #ffffff;
}
.mapa-etiqueta > .mapa-chip--parada.mapa-chip--izquierda::before {
  border-right-color: transparent;
  border-left-color: #ffffff;
}
</style>
