/**
 * Calendario de salidas: un día por columna (la fecha elegida en medio), una
 * fila por cada hora de salida (`HH:MM`) y en cada cruce las salidas de esa
 * hora, con lo ocupado (asientos o porciento). Filtro → query de
 * `/api/gestion-salidas/calendario`, la ventana de días (desde la fecha, para
 * el listado, o alrededor de ella, para la grilla), las filas hora × día, la
 * leyenda de rutas y los totales. Puro.
 */
import { aDia, deDia } from "./filtro.ts";
import { sumarDias } from "./programacion.ts";
import type { EstadoSalida, RutaCalendario, SalidaCalendario } from "./types.ts";

/** Días visibles, contados desde la fecha elegida (o alrededor de ella, en la grilla). */
export const VENTANAS = [1, 7, 15, 30] as const;
export type Ventana = (typeof VENTANAS)[number];
/** Cuántos días se ven: una ventana o, en la grilla, «ajustar» (los que quepan a lo ancho). */
export type Dias = Ventana | "ajustar";

/** Lo que muestra cada salida: asientos comprometidos o porciento de la capacidad. */
export type ModoOcupacion = "asientos" | "porciento";

export interface FiltroCalendario {
  /** Los días de la ventana (`AAAA-MM-DD`), en orden. */
  dias: readonly string[];
  /** Vacío = todos. */
  estados: EstadoSalida[];
  /** Vacío = todas. */
  empresas: number[];
  ruta: number | null;
  bus: number | null;
}

/** Por defecto todo menos las anuladas. */
export const ESTADOS_CALENDARIO: EstadoSalida[] = ["programada", "abordando", "iniciada", "finalizada"];

/** Días de la ventana (`AAAA-MM-DD`): `dias` desde `fecha`, en orden. */
export function ventana(fecha: string, dias: number): string[] {
  return Array.from({ length: dias }, (_, i) => sumarDias(fecha, i));
}

/** Días de las columnas de la grilla: `dias` con `fecha` en medio (con un número par, uno más después). */
export function ventanaCentrada(fecha: string, dias: number): string[] {
  return ventana(sumarDias(fecha, -Math.floor((dias - 1) / 2)), dias);
}

/** Cuántas columnas de `columna` px caben en `ancho` px: impar (la fecha queda en medio) y al menos una. */
export function diasQueCaben(ancho: number, columna: number): number {
  const n = Math.max(1, Math.floor(ancho / columna));
  return n % 2 ? n : n - 1;
}

/** Query de `/gestion-salidas/calendario`: el rango de la ventana y el resto del filtro (estado vacío = todos). */
export function aQueryCalendario(f: FiltroCalendario): string {
  const q = new URLSearchParams({ desde: f.dias[0]!, hasta: f.dias[f.dias.length - 1]!, estado: f.estados.join(",") });
  if (f.empresas.length) q.set("empresa", f.empresas.join(","));
  if (f.ruta) q.set("ruta", String(f.ruta));
  if (f.bus) q.set("bus", String(f.bus));
  return q.toString();
}

/** Cuánto ocupa (0–1, sin pasar de 1) o null si no se conoce la capacidad. */
export function fraccion(s: Pick<SalidaCalendario, "vendidos" | "capacidad">): number | null {
  return s.capacidad ? Math.min(1, s.vendidos / s.capacidad) : null;
}

/** El número de la celda: asientos comprometidos o el porciento (sin capacidad, los asientos). */
export function textoOcupacion(s: Pick<SalidaCalendario, "vendidos" | "capacidad">, modo: ModoOcupacion): string {
  const f = fraccion(s);
  return modo === "porciento" && f !== null ? `${Math.round((s.vendidos / s.capacidad!) * 100)}%` : String(s.vendidos);
}

/** «23 de 46 asientos (50 %)». */
export function detalleOcupacion(s: Pick<SalidaCalendario, "vendidos" | "capacidad">): string {
  if (!s.capacidad) return `${s.vendidos} asiento(s) comprometido(s)`;
  return `${s.vendidos} de ${s.capacidad} asientos (${Math.round((s.vendidos / s.capacidad) * 100)} %)`;
}

/** Nivel de ocupación para resaltar: vacía (< 25 %), media, alta (≥ 80 %), llena. */
export function nivel(s: Pick<SalidaCalendario, "vendidos" | "capacidad">): "vacia" | "media" | "alta" | "llena" | null {
  const f = fraccion(s);
  if (f === null) return null;
  return f >= 1 ? "llena" : f >= 0.8 ? "alta" : f < 0.25 ? "vacia" : "media";
}

/** Una fila de la grilla: una hora local (`HH:MM`) y, por día (`AAAA-MM-DD`), las salidas a esa hora. */
export interface FilaCalendario {
  hora: string;
  celdas: Map<string, SalidaCalendario[]>;
}

/**
 * Filas de la grilla: cada hora local (`HH:MM`) con al menos una salida en
 * alguno de los `dias`, de la más temprana a la más tardía; en cada celda,
 * las salidas por ruta. Las de otros días no cuentan.
 */
export function filasPorHora(items: readonly SalidaCalendario[], dias: readonly string[]): FilaCalendario[] {
  const enVentana = new Set(dias);
  const porHora = new Map<string, Map<string, SalidaCalendario[]>>();
  for (const s of items) {
    const dia = aDia(new Date(s.fecha));
    if (!enVentana.has(dia)) continue;
    const hora = horaMinuto(s.fecha);
    let celdas = porHora.get(hora);
    if (!celdas) porHora.set(hora, (celdas = new Map()));
    const lista = celdas.get(dia);
    if (lista) lista.push(s);
    else celdas.set(dia, [s]);
  }
  for (const celdas of porHora.values()) for (const lista of celdas.values()) lista.sort((a, b) => a.rutaId - b.rutaId || a.id - b.id);
  return [...porHora].sort(([a], [b]) => a.localeCompare(b)).map(([hora, celdas]) => ({ hora, celdas }));
}

export interface Totales {
  salidas: number;
  vendidos: number;
  /** Asientos ofrecidos (las anuladas no ofrecen). */
  capacidad: number;
}

/** Totales de un conjunto de salidas (un día, la ventana). */
export function totales(items: readonly SalidaCalendario[]): Totales {
  let vendidos = 0;
  let capacidad = 0;
  for (const s of items) {
    vendidos += s.vendidos;
    if (s.estado !== "cancelada") capacidad += s.capacidad ?? 0;
  }
  return { salidas: items.length, vendidos, capacidad };
}

/** Tono (0–359) de una ruta: estable por id y bien separado entre ids vecinos (ángulo áureo). */
export const tonoRuta = (id: number) => Math.round((id * 137.508) % 360);

export interface EntradaLeyenda {
  ruta: RutaCalendario;
  tono: number;
  salidas: number;
}

/** Orígenes que van primero en la leyenda, en este orden. Sin acentos ni mayúsculas; «Santa Elena, Flores» vale por «Santa Elena». */
const ORIGENES_PRIMERO = ["guatemala", "aguilar batres", "santa elena"];

const claveOrigen = (origen: string | null) => (origen ?? "").normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

/** Lugar del origen entre `ORIGENES_PRIMERO`; los demás, después. */
function posicionOrigen(origen: string | null): number {
  const n = claveOrigen(origen);
  const i = ORIGENES_PRIMERO.findIndex((p) => n === p || n.startsWith(`${p} `) || n.startsWith(`${p},`));
  return i < 0 ? ORIGENES_PRIMERO.length : i;
}

/**
 * Las rutas con salidas en la ventana, agrupadas por origen (las rutas de un
 * mismo origen quedan seguidas): primero los de `ORIGENES_PRIMERO`, luego los
 * demás por sus salidas totales, de más a menos. Dentro de cada origen, de la
 * ruta que más salidas tiene a la que menos.
 */
export function leyenda(items: readonly SalidaCalendario[], rutas: readonly RutaCalendario[]): EntradaLeyenda[] {
  const n = new Map<number, number>();
  for (const s of items) n.set(s.rutaId, (n.get(s.rutaId) ?? 0) + 1);
  const entradas = rutas.filter((r) => n.has(r.id)).map((r) => ({ ruta: r, tono: tonoRuta(r.id), salidas: n.get(r.id)! }));
  const totalPorOrigen = new Map<string, number>();
  for (const e of entradas) {
    const o = claveOrigen(e.ruta.origen);
    totalPorOrigen.set(o, (totalPorOrigen.get(o) ?? 0) + e.salidas);
  }
  return entradas.sort(
    (a, b) =>
      posicionOrigen(a.ruta.origen) - posicionOrigen(b.ruta.origen) ||
      totalPorOrigen.get(claveOrigen(b.ruta.origen))! - totalPorOrigen.get(claveOrigen(a.ruta.origen))! ||
      claveOrigen(a.ruta.origen).localeCompare(claveOrigen(b.ruta.origen)) ||
      b.salidas - a.salidas ||
      a.ruta.nombre.localeCompare(b.ruta.nombre),
  );
}

/** «GUA → SEP» con las siglas; si faltan, los nombres. */
export const puntas = (r: Pick<RutaCalendario, "origen" | "destino" | "origenAlias" | "destinoAlias">) => `${r.origenAlias || r.origen || "?"} → ${r.destinoAlias || r.destino || "?"}`;

/** Dónde cae `ahora` en el calendario: el día y la hora (`HH:MM`). */
export function ahoraEn(ahora: Date): { dia: string; hora: string } {
  return { dia: aDia(ahora), hora: horaMinuto(ahora) };
}

/** Hora local de una fecha (ISO), `HH:MM`. */
export function horaMinuto(iso: string | Date): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/**
 * La hora que eligió el usuario en el selector de fecha y hora, o null si no
 * la cambió (la mostrada, `null` = 00:00). El selector copia la hora del modelo
 * al elegir un día: solo una hora distinta a la mostrada cuenta. Los minutos
 * van de cinco en cinco (lo que se escribe a mano se redondea al más cercano).
 */
export function horaElegida(elegida: Date, mostrada: string | null): string | null {
  const cinco = new Date(elegida);
  cinco.setMinutes(Math.round(elegida.getMinutes() / 5) * 5, 0, 0);
  const hora = horaMinuto(cinco);
  return hora === (mostrada ?? "00:00") ? null : hora;
}

/** Un día (`AAAA-MM-DD`) con su hora (`HH:MM`, o 00:00 si no la hay) como fecha local. */
export function diaConHora(dia: string, hora: string | null): Date {
  const [a, m, d] = dia.split("-").map(Number);
  const [h, mi] = (hora ?? "00:00").split(":").map(Number);
  return new Date(a!, m! - 1, d!, h!, mi!);
}

/** Mueve la fecha `n` días. */
export const desplazar = (fecha: string, n: number) => sumarDias(fecha, n);

/** Rango de horas de la grilla (`HH:MM`, ambos extremos incluidos). */
export interface RangoHoras {
  desde: string;
  hasta: string;
}

/** Las horas distintas (`HH:MM`) de las salidas de `dias`, de la más temprana a la más tardía: las muescas del rango de horas. */
export function muescasDe(items: readonly SalidaCalendario[], dias: readonly string[]): string[] {
  const enVentana = new Set(dias);
  const horas = new Set<string>();
  for (const s of items) if (enVentana.has(aDia(new Date(s.fecha)))) horas.add(horaMinuto(s.fecha));
  return [...horas].sort();
}

/** ¿`hora` (`HH:MM`) cae en el rango, extremos incluidos? Sin rango, sí. */
export const enRango = (hora: string, r: RangoHoras | null) => !r || (hora >= r.desde && hora <= r.hasta);

/**
 * Dónde van las palancas: la primera muesca desde `r.desde` y la última hasta
 * `r.hasta` (sin rango, los extremos). Null si ninguna muesca cae en el rango.
 */
export function indicesDeRango(muescas: readonly string[], r: RangoHoras | null): [number, number] | null {
  if (!muescas.length) return null;
  if (!r) return [0, muescas.length - 1];
  const i = muescas.findIndex((h) => h >= r.desde);
  let j = muescas.length - 1;
  while (j >= 0 && muescas[j]! > r.hasta) j--;
  return i < 0 || j < 0 || i > j ? null : [i, j];
}

/** El rango entre las muescas `i` y `j`; null si va de la primera a la última (no filtra nada). */
export function rangoEntre(muescas: readonly string[], i: number, j: number): RangoHoras | null {
  return i <= 0 && j >= muescas.length - 1 ? null : { desde: muescas[i]!, hasta: muescas[j]! };
}

/** La muesca más cercana a `x` px (con `paso` px entre muescas), sin salir de `min`..`max`. */
export const muescaCercana = (x: number, paso: number, min: number, max: number) => Math.min(max, Math.max(min, Math.round(paso > 0 ? x / paso : 0)));

/** ¿`dia` cae en la ventana de `f`? */
/** Fin de semana (sáb o dom), para atenuar la columna. */
export const finDeSemana = (dia: string) => [0, 6].includes(deDia(dia).getDay());
