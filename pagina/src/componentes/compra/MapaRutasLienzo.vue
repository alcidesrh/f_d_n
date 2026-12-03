<!--
  El mapa de MapLibre de `MapaRutas` (chunk aparte: MapLibre, el worker y el
  mapa base). Dibuja la `vista` que le dan: la red de fondo, encima cada camino
  con su color (corridos un poco a los lados donde comparten tramo, para que se
  vean todos), un punto en los extremos y la etiqueta del origen y los finales.
  Mapa base propio en `/mapas/` (ADR-055) o fondo liso si no está preparado.
  Para no pedir de más: zoom acotado al país, sin rotar ni inclinar, y gestos
  cooperativos (la rueda y un dedo siguen moviendo la página).
-->
<template>
  <!-- `h-full`: MapLibre le pone `position: relative` al contenedor (un `absolute inset-0` quedaría en 0). -->
  <div ref="contenedor" class="h-full w-full" />
</template>

<script setup lang="ts">
import type { AddLayerObject, Map as MapaLibre } from "maplibre-gl";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useI18n } from "vue-i18n";
import { asegurarCapas, encuadrar, Etiquetas, fijarDatos, globoAlPasar } from "@/shared/mapa/capas";
import { estiloBase } from "@/shared/mapa/estilo";
import { coleccion, lineas, linea, punto, type LatLng } from "@/shared/mapa/geo";
import { cargarManifiesto } from "@/shared/mapa/manifiesto";
import { maplibregl } from "@/shared/mapa/maplibre";
import type { Vista } from "@/mapaRutas";

const props = defineProps<{ vista: Vista; resaltado: string | null }>();
const { t } = useI18n();

const contenedor = ref<HTMLElement | null>(null);
let mapa: MapaLibre | null = null;
let etiquetas: Etiquetas | null = null;
let listo = false;
let observador: ResizeObserver | undefined;

const MARCA = "#1d4ed8";
/** Borde del origen: oscuro, para que se distinga de los finales (que llevan el color de su camino). */
const ORIGEN = "#0f172a";

/** Guiones (en anchos de línea): la red y los caminos discontinuos. */
const CAPAS: AddLayerObject[] = [
  { id: "red", type: "line", source: "red", layout: { "line-cap": "round", "line-join": "round" }, paint: { "line-color": MARCA, "line-width": 2, "line-dasharray": [2, 2], "line-opacity": ["case", ["boolean", ["get", "fondo"], false], 0.25, 0.75] } },
  {
    id: "caminos",
    type: "line",
    source: "caminos",
    layout: { "line-cap": "round", "line-join": "round" },
    paint: {
      "line-color": ["get", "color"],
      "line-offset": ["get", "corrimiento"],
      "line-width": ["case", ["boolean", ["get", "tenue"], false], 2, 3.5],
      "line-dasharray": [2, 1.5],
      "line-opacity": ["case", ["boolean", ["get", "tenue"], false], 0.3, 1],
    },
  },
  { id: "puntos", type: "circle", source: "puntos", paint: { "circle-radius": ["case", ["boolean", ["get", "extremo"], false], 6, 4], "circle-color": "#ffffff", "circle-stroke-width": ["case", ["boolean", ["get", "extremo"], false], 3, 2], "circle-stroke-color": ["get", "color"] } },
];

/** Píxeles entre caminos que van juntos; con muchos se aprietan para no pasar de unos 24 px de ancho. */
const corrimiento = (i: number, n: number) => (n < 2 ? 0 : (i - (n - 1) / 2) * Math.min(4, 24 / (n - 1)));

const escapar = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

function dibujar(animar: boolean) {
  const m = mapa;
  if (!m || !listo) return;
  const v = props.vista;
  const resaltado = props.resaltado;
  const n = v.caminos.length;
  fijarDatos(m, "red", lineas(v.red.map((l) => linea(l, { fondo: v.extremos.length > 0 }))));
  // El resaltado al final: queda encima de los demás, que se ven tenues.
  const orden = [...v.caminos.entries()].sort(([, a], [, b]) => Number(a.clave === resaltado) - Number(b.clave === resaltado));
  fijarDatos(
    m,
    "caminos",
    lineas(orden.flatMap(([i, c]) => c.lineas.map((l) => linea(l, { color: c.color, corrimiento: corrimiento(i, n), tenue: resaltado !== null && c.clave !== resaltado })))),
  );
  // Cada final con el color de su camino; el origen y los extremos de la red, aparte.
  const colorDe = new Map(v.caminos.map((c) => [c.enclaves.at(-1)!, c.color]));
  const extremos = new Set(v.extremos.map((e) => e.id));
  const origen = v.extremos[0]?.id;
  fijarDatos(
    m,
    "puntos",
    coleccion(v.puntos.map((e) => punto([e.lat, e.lng], { nombre: e.nombre, extremo: extremos.has(e.id), color: e.id === origen ? ORIGEN : (colorDe.get(e.id) ?? MARCA) }))),
  );
  asegurarCapas(m, CAPAS);
  etiquetas?.fijar(v.extremos.map((e) => ({ clave: String(e.id), en: [e.lat, e.lng] as LatLng, texto: e.nombre })));

  const elegido = resaltado ? v.caminos.find((c) => c.clave === resaltado) : undefined;
  const encuadre: LatLng[] = elegido ? elegido.lineas.flat() : n ? v.caminos.flatMap((c) => c.lineas.flat()) : v.extremos.length ? v.extremos.map((e) => [e.lat, e.lng] as LatLng) : v.red.flat();
  encuadrar(m, encuadre, { margen: 40, maxZoom: 10, animar });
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
  etiquetas = new Etiquetas(mapa);
  mapa.once("load", () => {
    listo = true;
    dibujar(false);
    globoAlPasar(mapa!, "puntos", (p) => escapar(String(p.nombre ?? "")));
  });
  // El alto cambia al elegir el viaje (y con la ventana): se ajusta y se vuelve a encuadrar.
  observador = new ResizeObserver(() => {
    mapa?.resize();
    dibujar(false);
  });
  observador.observe(el);
});

watch(
  () => [props.vista, props.resaltado],
  () => dibujar(true),
);

onBeforeUnmount(() => {
  observador?.disconnect();
  mapa?.remove();
  mapa = null;
});
</script>
