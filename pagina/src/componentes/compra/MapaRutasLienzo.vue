<!--
  El mapa de MapLibre de `MapaRutas` (chunk aparte: MapLibre, el worker y el
  mapa base). Dibuja la `vista` que le dan: la red de fondo, encima la
  trayectoria del viaje con un borde blanco, los puntos y las etiquetas, que no
  se pisan (`EtiquetasMapa`). Al pasar el puntero por un punto (o al tocarlo),
  su nombre. Sin destino, las rutas del ciclo pasan una por una (`CicloRutas`) en
  un encuadre que las abarca todas. Mapa base propio en `/mapas/` (ADR-055) o fondo
  liso si no está preparado. Para no pedir de más: zoom acotado al país, sin rotar
  ni inclinar, y gestos cooperativos (la rueda y un dedo siguen moviendo la página).
-->
<template>
  <!-- `h-full`: MapLibre le pone `position: relative` al contenedor (un `absolute inset-0` quedaría en 0). -->
  <div ref="contenedor" class="h-full w-full" />
</template>

<script setup lang="ts">
import type { AddLayerObject, Map as MapaLibre, MapMouseEvent } from "maplibre-gl";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { plegarAtribucion } from "@/shared/mapa/atribucion";
import { asegurarCapas, encuadrar, fijarDatos } from "@/shared/mapa/capas";
import { estiloBase } from "@/shared/mapa/estilo";
import { coleccion, lineas, linea, punto, type LatLng } from "@/shared/mapa/geo";
import { cargarManifiesto } from "@/shared/mapa/manifiesto";
import { maplibregl } from "@/shared/mapa/maplibre";
import { CicloRutas } from "@/cicloRutas";
import { EtiquetasMapa } from "@/etiquetasMapa";
import type { Vista } from "@/mapaRutas";
import { nombreCorto } from "@/recorrido";

const props = defineProps<{ vista: Vista }>();
const { t } = useI18n();

const contenedor = ref<HTMLElement | null>(null);
let mapa: MapaLibre | null = null;
let etiquetas: EtiquetasMapa | null = null;
let ciclo: CicloRutas | null = null;
let listo = false;
let observador: ResizeObserver | undefined;

const MARCA = "#1d4ed8";
/** Borde del origen del viaje: oscuro. */
const ORIGEN = "#0f172a";

const CAPAS: AddLayerObject[] = [
  { id: "red", type: "line", source: "red", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": MARCA, "line-width": 2, "line-dasharray": [2, 2], "line-opacity": ["case", ["boolean", ["get", "fondo"], false], 0.25, 0.75] } },
  // Debajo del camino: el borde blanco lo separa del mapa base.
  {
    id: "caminos-borde",
    type: "line",
    source: "caminos",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": "#ffffff", "line-width": 7, "line-opacity": 0.9 },
  },
  {
    id: "caminos",
    type: "line",
    source: "caminos",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: { "line-color": ["get", "color"], "line-width": 4.5 },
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

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function dibujar(animar: boolean) {
  const m = mapa;
  if (!m || !listo) return;
  const v = props.vista;
  const enCiclo = v.ciclo.length > 0;
  fijarDatos(m, "red", lineas(v.red.map((l) => linea(l, { fondo: v.extremos.length > 0 }))));
  fijarDatos(m, "caminos", lineas(v.caminos.flatMap((c) => c.lineas.map((l) => linea(l, { color: c.color })))));
  // Los puntos del camino con su color; el origen del viaje, oscuro.
  const enCamino = new Map<number, string>();
  for (const c of v.caminos) for (const id of c.enclaves) enCamino.set(id, c.color);
  const extremos = new Set(v.extremos.map((e) => e.id));
  const origen = v.extremos[0]?.id;
  const color = (id: number) => (id === origen && enCamino.has(id) ? ORIGEN : (enCamino.get(id) ?? MARCA));
  fijarDatos(m, "puntos", coleccion(v.puntos.map((e) => punto([e.lat, e.lng], { id: String(e.id), nombre: e.nombre, extremo: extremos.has(e.id), color: color(e.id) }))));
  asegurarCapas(m, CAPAS);
  // Las rutas, discontinuas.
  m.setPaintProperty("caminos", "line-dasharray", [2, 1.5]);
  etiquetas?.fijar([
    ...v.extremos.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: nombreCorto(e.nombre) })),
    ...v.intermedios.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: nombreCorto(e.nombre), parada: true })),
  ]);

  // Sin destino, las rutas del ciclo pasan una por una en un encuadre que las abarca todas; con destino, se corta.
  const encuadre: LatLng[] = enCiclo
    ? v.ciclo.flatMap((r) => r.paradas.map((e) => [e.lat, e.lng] as LatLng))
    : v.caminos.length
      ? v.caminos.flatMap((c) => c.lineas.flat())
      : v.extremos.length
        ? v.extremos.map((e) => [e.lat, e.lng] as LatLng)
        : v.red.flat();
  encuadrar(m, encuadre, { margen: 40, maxZoom: 10, animar });
  if (enCiclo) ciclo?.iniciar(v.ciclo);
  else ciclo?.detener();
}

/** El nombre del punto bajo el puntero, en un globo. */
function globoAlPasar(m: MapaLibre) {
  const globo = new maplibregl.Popup({ closeButton: false, closeOnClick: false, className: "mapa-globo", offset: 10, maxWidth: "18rem" });
  const mostrar = (e: MapMouseEvent) => {
    const { x, y } = e.point;
    const f = m
      .queryRenderedFeatures(
        [
          [x - 5, y - 5],
          [x + 5, y + 5],
        ],
        { layers: ["puntos"] },
      )
      .find((f) => f.properties?.nombre);
    m.getCanvas().style.cursor = f ? "pointer" : "";
    if (!f) return void globo.remove();
    globo.setLngLat(f.geometry.type === "Point" ? (f.geometry.coordinates as [number, number]) : e.lngLat).setHTML(escapar(String(f.properties.nombre))).addTo(m);
  };
  m.on("mousemove", mostrar);
  m.on("click", mostrar);
  m.on("mouseout", () => globo.remove());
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
  mapa.addControl(new maplibregl.NavigationControl({ showCompass: false }), "top-left");
  etiquetas = new EtiquetasMapa(mapa);
  ciclo = new CicloRutas(mapa);
  mapa.once("load", () => {
    plegarAtribucion(mapa!);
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
  ciclo?.destruir();
  ciclo = null;
  mapa?.remove();
  mapa = null;
});
</script>

<style>
/* La ruta en turno del ciclo (`CicloRutas`): un SVG encima del mapa y debajo de las etiquetas, con una
   línea azul continua sobre un borde blanco, y sus puntos. */
.mapa-ciclo {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  pointer-events: none;
}
.mapa-ciclo__borde,
.mapa-ciclo__linea {
  fill: none;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.mapa-ciclo__borde {
  stroke: #ffffff;
  stroke-opacity: 0.9;
  stroke-width: 6.5;
}
.mapa-ciclo__linea {
  stroke: #1d4ed8;
  stroke-width: 4;
}
.mapa-ciclo__punta,
.mapa-ciclo__parada {
  fill: #ffffff;
  stroke: #1d4ed8;
  stroke-width: 2;
}
.mapa-ciclo__punta {
  stroke-width: 3;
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
