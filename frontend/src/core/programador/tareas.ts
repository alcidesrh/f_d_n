/**
 * Programador de tareas (ADR-044, ADR-081): el latido y el plan de cada tarea
 * (`/api/programador`, `config.editar`), las colas de Messenger y las reglas
 * puras de cómo se muestra y se edita.
 */
import { http, request } from "@/core/http";

export interface EstadoTarea {
  codigo: string;
  nombre: string;
  /** «Cada minuto», «Cada día a las 01:30» (con los ajustes). */
  cuando: string;
  ultimoInicio: string | null;
  ultimoFin: string | null;
  ultimoExito: string | null;
  duracionMs: number | null;
  resultado: "ok" | "error" | "omitida" | null;
  error: string | null;
  resumen: Record<string, unknown> | null;
  corridas: number;
  fallosSeguidos: number;
  /** Sin una corrida buena dentro de su tolerancia. */
  detenida: boolean;
  /** Pausada en la administración: el horario no la corre. */
  pausada?: boolean;
  /** Empezó hace menos de una hora y no ha terminado. */
  enCurso?: boolean;
  /** Empezó hace más de una hora y no terminó: el worker murió a medias. */
  interrumpida?: boolean;
}

export interface ParametroTarea {
  clave: string;
  etiqueta: string;
  defecto: number;
  minimo: number;
  maximo: number;
  unidad: string;
  ayuda: string;
}

export interface PlanTarea {
  activa: boolean;
  frecuencia: string;
  hora: string | null;
  tolerancia: string;
  parametros: Record<string, number>;
  /** Solo las que tienen hora (ancla): las de intervalo dependen de cuándo arrancó el programador. */
  proxima: string | null;
}

export interface TareaProgramada extends EstadoTarea {
  plan: PlanTarea;
  catalogo: { frecuencia: string; hora: string | null; tolerancia: string; cuando: string };
  ajuste: {
    frecuencia: string | null;
    hora: string | null;
    tolerancia: string | null;
    parametros: Record<string, number>;
    activa: boolean;
    cambiadoEn: string | null;
    cambiadoPor: string | null;
  } | null;
  parametros: ParametroTarea[];
  cola: string;
  /** Mensajes de esta tarea esperando en la cola `tareas`. */
  esperando: number;
}

export interface Cola {
  cola: string;
  esperando: number;
  enProceso: number;
  masVieja: string | null;
}

export interface EstadoProgramador {
  tareas: TareaProgramada[];
  colas: Cola[];
  /** Trabajos en segundo plano que agotaron sus reintentos. */
  fallidos: number;
  horaReportes: string;
  historialDias: number;
}

export interface Corrida {
  inicio: string;
  fin: string | null;
  duracionMs: number | null;
  resultado: "ok" | "error" | "omitida";
  error: string | null;
  resumen: Record<string, unknown> | null;
  /** Quién la pidió a mano; null: el horario. */
  quien: string | null;
}

export interface Fallido {
  id: string;
  clase: string;
  mensaje: string;
  error: string | null;
  claseError: string | null;
  colaOriginal: string | null;
  fallo: string | null;
  reintentos: number;
}

/** Lo que se manda al guardar: null vuelve a lo del catálogo; lo que no va se conserva. */
export interface CambioTarea {
  activa?: boolean;
  frecuencia?: string | null;
  hora?: string | null;
  tolerancia?: string | null;
  parametros?: Record<string, number | null>;
}

const BASE = "/programador";

export const fetchProgramador = (silent = false) => http.get<EstadoProgramador>(`${BASE}/tareas`, { silent });
export const ejecutarTarea = (codigo: string) => http.post<{ encolada: string }>(`${BASE}/tareas/${codigo}/ejecutar`, {});
export const ajustarTarea = (codigo: string, cambio: CambioTarea) => request<TareaProgramada>(`${BASE}/tareas/${codigo}`, { method: "PUT", body: cambio });
export const restablecerTarea = (codigo: string) => request<TareaProgramada>(`${BASE}/tareas/${codigo}/ajustes`, { method: "DELETE" });
export const detenerTarea = (codigo: string) => http.post<TareaProgramada & { quitadosDeLaCola: number }>(`${BASE}/tareas/${codigo}/detener`, {});
export const vaciarColaTarea = (codigo: string) => request<{ quitadosDeLaCola: number }>(`${BASE}/tareas/${codigo}/cola`, { method: "DELETE" });
export const fetchHistorial = (codigo: string, limite = 100) => http.get<{ corridas: Corrida[] }>(`${BASE}/tareas/${codigo}/historial?limite=${limite}`);
export const fetchColas = () => http.get<{ colas: Cola[]; fallidos: Fallido[] }>(`${BASE}/colas`);
export const reintentarFallido = (id: string) => http.post<{ ok: boolean }>(`${BASE}/fallidos/${id}/reintentar`, {});
export const descartarFallido = (id: string) => request<{ ok: boolean }>(`${BASE}/fallidos/${id}`, { method: "DELETE" });
export const todosLosFallidos = (accion: "reintentar" | "descartar") => http.post<{ procesados: number }>(`${BASE}/fallidos`, { accion });

export type Salud = "detenida" | "error" | "bien" | "sin-correr" | "pausada" | "en-curso" | "interrumpida";

export function salud(t: EstadoTarea): Salud {
  if (t.enCurso) return "en-curso";
  if (t.pausada) return "pausada";
  if (t.detenida) return "detenida";
  if (t.interrumpida) return "interrumpida";
  if (t.resultado === "error") return "error";
  return t.ultimoExito ? "bien" : "sin-correr";
}

export const SALUD: Record<Salud, { etiqueta: string; severidad: "danger" | "warn" | "success" | "secondary" | "info" | "contrast" }> = {
  detenida: { etiqueta: "Detenida", severidad: "danger" },
  error: { etiqueta: "Falló la última", severidad: "warn" },
  bien: { etiqueta: "Al día", severidad: "success" },
  "sin-correr": { etiqueta: "Aún no corre", severidad: "secondary" },
  pausada: { etiqueta: "Pausada", severidad: "contrast" },
  "en-curso": { etiqueta: "Corriendo", severidad: "info" },
  interrumpida: { etiqueta: "Interrumpida", severidad: "warn" },
};

/** El programador nunca corrió nada: los contenedores no están arriba (o es una instalación nueva). */
export const nuncaCorrio = (tareas: EstadoTarea[]) => tareas.length > 0 && tareas.every((t) => t.ultimoInicio === null);

/** `{ reservas: 2, ventas: 0 }` → «reservas 2 · ventas 0»; anida un nivel. */
export function describirResumen(resumen: Record<string, unknown> | null): string {
  if (!resumen) return "";
  return Object.entries(resumen)
    .map(([clave, valor]) => {
      if (valor !== null && typeof valor === "object") return `${clave}: ${describirResumen(valor as Record<string, unknown>)}`;
      if (typeof valor === "boolean") return valor ? clave : `sin ${clave}`;
      return `${clave} ${String(valor)}`;
    })
    .join(" · ");
}

/** 820 → «820 ms»; 75_300 → «1 min 15 s». */
export function duracion(ms: number | null): string {
  if (ms === null) return "";
  if (ms < 1000) return `${ms} ms`;
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;
}

/* ——— Intervalos («10 minutes», «1 day»): como los entiende el backend ——— */

export type Unidad = "minute" | "hour" | "day";

export const UNIDADES: { value: Unidad; label: string; plural: string; segundos: number }[] = [
  { value: "minute", label: "minuto", plural: "minutos", segundos: 60 },
  { value: "hour", label: "hora", plural: "horas", segundos: 3600 },
  { value: "day", label: "día", plural: "días", segundos: 86400 },
];

export interface Intervalo {
  cantidad: number;
  unidad: Unidad;
}

/** «10 minutes» → { 10, minute }; null si no se entiende. */
export function leerIntervalo(texto: string | null | undefined): Intervalo | null {
  const m = /^\s*(\d+)\s*(minute|hour|day)s?\s*$/i.exec(texto ?? "");
  if (!m) return null;
  return { cantidad: Number(m[1]), unidad: m[2]!.toLowerCase() as Unidad };
}

/** { 10, minute } → «10 minutes» (lo que guarda el backend). */
export const escribirIntervalo = (i: Intervalo) => `${i.cantidad} ${i.unidad}${i.cantidad === 1 ? "" : "s"}`;

export function segundos(i: Intervalo | null): number {
  return i ? i.cantidad * (UNIDADES.find((u) => u.value === i.unidad)?.segundos ?? 60) : 0;
}

/** «10 minutes» → «10 minutos»; «1 day» → «1 día». */
export function intervaloLegible(texto: string | null | undefined): string {
  const i = leerIntervalo(texto);
  if (!i) return texto ?? "";
  const u = UNIDADES.find((x) => x.value === i.unidad)!;
  return `${i.cantidad} ${i.cantidad === 1 ? u.label : u.plural}`;
}

/** Lo que el formulario deja guardar, con el mismo criterio que el backend. */
export function validarPlan(frecuencia: Intervalo | null, tolerancia: Intervalo | null, hora: string | null): string | null {
  if (!frecuencia || frecuencia.cantidad < 1) return "La frecuencia tiene que ser de al menos 1 minuto.";
  if (segundos(frecuencia) > 31 * 86400) return "La frecuencia no puede pasar de 31 días.";
  if (!tolerancia || tolerancia.cantidad < 1) return "Falta la tolerancia.";
  if (segundos(tolerancia) > 31 * 86400) return "La tolerancia no puede pasar de 31 días.";
  if (segundos(tolerancia) <= segundos(frecuencia)) return "La tolerancia tiene que ser mayor que la frecuencia: si no, la tarea se daría por detenida entre dos corridas.";
  if (hora && !/^([01]\d|2[0-3]):[0-5]\d$/.test(hora)) return "La hora va como HH:MM.";
  return null;
}

/**
 * La próxima vez que corre, aproximada: con ancla, la del backend; por
 * intervalo, la última corrida más la frecuencia.
 */
export function proximaCorrida(t: TareaProgramada, ahora: Date): Date | null {
  if (!t.plan.activa) return null;
  if (t.plan.proxima) return new Date(t.plan.proxima);
  if (!t.ultimoInicio) return null;
  const s = segundos(leerIntervalo(t.plan.frecuencia));
  if (!s) return null;
  let proxima = new Date(t.ultimoInicio).getTime() + s * 1000;
  while (proxima < ahora.getTime()) proxima += s * 1000;
  return new Date(proxima);
}

/** Pantalla con la configuración de lo que hace la tarea (quién recibe, qué se mantiene…). */
export const CONFIGURACION_RELACIONADA: Record<string, { ruta: string; etiqueta: string; query?: Record<string, string> }> = {
  sincronizar_legado: { ruta: "administracion-sincronizacion", etiqueta: "Migración y sincronización" },
  barrer_salidas_legado: { ruta: "administracion-sincronizacion", etiqueta: "Migración y sincronización" },
  bitacora_diaria: { ruta: "configuracion-bitacora-diaria", etiqueta: "Bitácora diaria" },
  mensajes_predeterminados: { ruta: "mensajes-predeterminados", etiqueta: "Mensajes predeterminados" },
  revisar_anomalias: { ruta: "mensajes-predeterminados", etiqueta: "Mensajes predeterminados" },
  reportes_diarios: { ruta: "mi-cuenta", etiqueta: "Mis reportes", query: { seccion: "notificaciones" } },
  certificar_pendientes: { ruta: "configuracion-forcon", etiqueta: "Certificador FEL" },
};
