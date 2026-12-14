/**
 * Reglas puras de la pantalla de venta: estado de cada asiento en el mapa,
 * paradas donde se puede subir/bajar y selección de asientos.
 */
import type { AsientoCroquis, ClaseAsiento, EstadoAsiento, EstadoVenta } from "@/core/croquis/types";
import type { AsientoOcupado, Importe, Parada, PlazaSalida, RutaVenta, SalidaDetalle } from "./types";

/** Cómo se ve una venta o una reserva en el mapa. */
export function estadoDeVenta(o: AsientoOcupado): EstadoVenta {
  if (o.estado === "reservado") return "reservado";
  // Sin cobro antes que el canal: importa más que no se cobró que dónde se emitió.
  if (o.sinCobro === "voucher") return "voucher";
  if (o.sinCobro === "cortesia") return "cortesia";
  if (o.canal === "web") return "ocupado-web";
  if (o.canal === "agencia") return "ocupado-agencia";
  return "ocupado";
}

/**
 * Cómo se pinta cada asiento en la taquilla, según lo que lo ocupa. Con
 * `clasesVendibles`, un asiento libre de otra clase queda `bloqueado`: no
 * tiene tarifa en el tramo elegido. Un libre recomendado (`recomendados`, el
 * ocupante que lo recomienda) queda `recomendado-<su estado de venta>`.
 */
export function estadoEnMapa(ocupados: readonly AsientoOcupado[], seleccion: readonly number[], clasesVendibles?: readonly ClaseAsiento[], recomendados: readonly AsientoOcupado[] = []): (asiento: AsientoCroquis) => EstadoAsiento {
  const porId = new Map(ocupados.map((o) => [o.asiento, o]));
  const elegidos = new Set(seleccion);
  const sugeridos = new Map(recomendados.map((r) => [r.asiento, r]));
  return (asiento) => {
    const id = asiento.id ?? -1;
    const o = porId.get(id);
    if (!o) {
      if (clasesVendibles && !clasesVendibles.includes(asiento.clase)) return "bloqueado";
      if (elegidos.has(id)) return "seleccionado";
      const vecino = sugeridos.get(id);
      return vecino ? `recomendado-${estadoDeVenta(vecino)}` : "disponible";
    }
    if (o.estado === "propio") return "seleccionado";
    return estadoDeVenta(o);
  };
}

/** Cuántos asientos del croquis hay en cada estado (para la leyenda del mapa). */
export function conteosPorEstado(croquis: readonly { tipo: string }[], estado: (a: AsientoCroquis) => EstadoAsiento): Partial<Record<EstadoAsiento, number>> {
  const n: Partial<Record<EstadoAsiento, number>> = {};
  for (const e of croquis) {
    if (e.tipo !== "asiento") continue;
    const k = estado(e as AsientoCroquis);
    n[k] = (n[k] ?? 0) + 1;
  }
  return n;
}

/** Quita de la selección los asientos que alguien más ocupó. */
export function depurarSeleccion(seleccion: readonly number[], ocupados: readonly AsientoOcupado[]): number[] {
  const tomados = new Set(ocupados.filter((o) => o.estado !== "propio").map((o) => o.asiento));
  return seleccion.filter((id) => !tomados.has(id));
}

/** Clases de asiento con tarifa en el trayecto elegido (ninguna si no es vendible). */
export function clasesDelTrayecto(detalle: Pick<SalidaDetalle, "trayectos">, trayectoId: number | null): ClaseAsiento[] {
  return detalle.trayectos.find((t) => t.id === trayectoId)?.clases ?? [];
}

/** Agrega o quita un asiento de la selección (respetando un máximo). */
export function alternar(seleccion: readonly number[], id: number, maximo = Infinity): number[] {
  if (seleccion.includes(id)) return seleccion.filter((x) => x !== id);
  return seleccion.length >= maximo ? [...seleccion] : [...seleccion, id];
}

/** Paradas donde se puede subir: las que son origen de algún trayecto vendible (con tarifa). */
export function paradasDeSubida(detalle: Pick<SalidaDetalle, "paradas" | "trayectos">): Parada[] {
  const origenes = new Set(detalle.trayectos.map((t) => t.origen));
  return detalle.paradas.filter((p) => origenes.has(p.id));
}

/** Paradas donde se puede bajar si se sube en `sube`. */
export function paradasDeBajada(detalle: Pick<SalidaDetalle, "paradas" | "trayectos">, sube: number | null): Parada[] {
  if (sube == null) return [];
  const destinos = new Set(detalle.trayectos.filter((t) => t.origen === sube).map((t) => t.destino));
  return detalle.paradas.filter((p) => destinos.has(p.id));
}

/** Id del trayecto vendible entre dos paradas. */
export function trayectoEntre(detalle: Pick<SalidaDetalle, "trayectos">, sube: number | null, baja: number | null): number | null {
  return detalle.trayectos.find((t) => t.origen === sube && t.destino === baja)?.id ?? null;
}

/**
 * Parada de subida por defecto: la estación desde donde se vende, si el
 * salida pasa por ella; si no, el origen.
 */
export function subidaPorDefecto(detalle: Pick<SalidaDetalle, "paradas" | "trayectos">, estacion: number | null): number | null {
  const subidas = paradasDeSubida(detalle);
  return subidas.find((p) => p.id === estacion)?.id ?? subidas[0]?.id ?? null;
}

/** Bajada por defecto: el final del salida (o la última posible). */
export function bajadaPorDefecto(detalle: Pick<SalidaDetalle, "paradas" | "trayectos">, sube: number | null): number | null {
  const bajadas = paradasDeBajada(detalle, sube);
  return bajadas[bajadas.length - 1]?.id ?? null;
}

const ZONA = "America/Guatemala";

/** `08:00 p. m.` en la hora de Guatemala. */
export const hora = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("es-GT", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: ZONA,
      }).format(new Date(iso))
    : "—";

/** `27/09/2026` en la hora de Guatemala. */
export const fecha = (iso: string | null | undefined) =>
  iso
    ? new Intl.DateTimeFormat("es-Es", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        timeZone: ZONA,
      }).format(new Date(iso))
    : "—";

/** Fecha local `AAAA-MM-DD` (lo que espera la API). */
export function diaISO(d: Date): string {
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
}

/** Importe como lo formatea el backend (`Q 1,250.00`). */
export function formatoImporte(centavos: number, moneda: string): Importe {
  const numero = (centavos / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return { centavos, moneda, texto: `${moneda === "GTQ" ? "Q" : moneda} ${numero}` };
}

/**
 * Suma de los totales de varias ventas; null si no hay ninguno o falta alguno
 * (aún sin cotizar). En monedas distintas no se suman: el texto los junta.
 */
export function sumarImportes(importes: readonly (Importe | null)[]): Importe | null {
  if (!importes.length || importes.some((i) => i === null)) return null;
  const lista = importes as Importe[];
  const moneda = lista[0]!.moneda;
  if (lista.some((i) => i.moneda !== moneda)) return { centavos: 0, moneda, texto: lista.map((i) => i.texto).join(" + ") };
  return formatoImporte(
    lista.reduce((t, i) => t + i.centavos, 0),
    moneda,
  );
}

/** Clave de idempotencia de una venta. */
export function nuevoToken(): string {
  return globalThis.crypto.randomUUID();
}

/** Días de calendario (en Guatemala) entre dos instantes: el "+1" de una llegada al día siguiente. */
export function diasEntre(desde: string, hasta: string): number {
  const dia = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(iso));
  return Math.round((Date.parse(dia(hasta)) - Date.parse(dia(desde))) / 86_400_000);
}

/** Hora de una punta del viaje: "≈ 05:20 a. m." si es estimada, "—" si no se conoce. */
export const horaViaje = (p: { hora: string | null; aprox: boolean }) => (p.hora ? `${p.aprox ? "≈ " : ""}${hora(p.hora)}` : "—");

/** Sigla de una estación: su alias (GUA) o, sin él, las tres primeras letras del nombre. */
export function sigla(estacion: { alias: string | null; nombre: string | null } | null | undefined): string {
  const alias = estacion?.alias?.trim();
  if (alias) return alias.toUpperCase();
  const nombre = estacion?.nombre?.trim();
  return nombre ? nombre.slice(0, 3).toUpperCase() : "?";
}

/** `GUA → FLO`. */
export const siglasRuta = (ruta: Pick<RutaVenta, "origen" | "destino">) => `${sigla(ruta.origen)} → ${sigla(ruta.destino)}`;

/** Asientos libres de cada clase en el tramo de la lista; sin `plazas`, vacío (no se sabe). */
export function libresPorClase(plazas: readonly PlazaSalida[] | undefined): Partial<Record<ClaseAsiento, number>> {
  const libres: Partial<Record<ClaseAsiento, number>> = {};
  for (const p of plazas ?? []) libres[p.clase] = (libres[p.clase] ?? 0) + Math.max(0, p.capacidad - p.vendidos);
  return libres;
}

/** Asientos libres en cada planta (de abajo arriba); vacío si el bus tiene una sola planta o no se sabe. */
export function libresPorPlanta(plazas: readonly PlazaSalida[] | undefined): { planta: number; libres: number }[] {
  const porPlanta = new Map<number, number>();
  for (const p of plazas ?? []) porPlanta.set(p.planta, (porPlanta.get(p.planta) ?? 0) + Math.max(0, p.capacidad - p.vendidos));
  if (porPlanta.size < 2) return [];
  return [...porPlanta].sort(([a], [b]) => a - b).map(([planta, libres]) => ({ planta, libres }));
}
