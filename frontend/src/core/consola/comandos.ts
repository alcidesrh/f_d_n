/**
 * Comandos de la administración del sistema (ADR-081): el catálogo de cada
 * tema (`/api/consola/comandos?tema=`), sus operaciones en segundo plano y
 * las reglas puras de cómo se piden y se muestran.
 */
import { http, request } from "@/core/http";

export type Tema = "sincronizacion" | "sistema" | "programador";
export type Riesgo = "lectura" | "cambia" | "peligroso";
export type EstadoOperacion = "en_cola" | "corriendo" | "ok" | "error" | "cancelada" | "interrumpida";

export interface ParametroComando {
  nombre: string;
  etiqueta: string;
  tipo: "bool" | "texto" | "entero" | "fecha" | "opcion";
  ayuda: string;
  requerido: boolean;
  opciones: string[];
}

export interface Comando {
  comando: string;
  tema: Tema;
  grupo: string;
  titulo: string;
  descripcion: string;
  riesgo: Riesgo;
  parametros: ParametroComando[];
  ejecutable: boolean;
  nota: string | null;
  /** Pantalla de la aplicación que lo reemplaza (nombre de ruta). */
  pantalla: string | null;
  /** Cómo se escribe en la consola. */
  linea: string;
}

export interface ComandoServidor {
  comando: string;
  tema: Tema;
  grupo: string;
  descripcion: string;
}

export interface Operacion {
  id: number;
  comando: string;
  titulo: string;
  tema: Tema;
  parametros: Record<string, unknown>;
  estado: EstadoOperacion;
  codigoSalida: number | null;
  solicitadoPor: string | null;
  solicitadoEn: string | null;
  inicio: string | null;
  fin: string | null;
  /** Solo al pedir una (`GET /operaciones/{id}`). */
  salida?: string;
}

export interface CatalogoTema {
  tema: Tema;
  comandos: Comando[];
  host: ComandoServidor[];
  operaciones: Operacion[];
  puedeEjecutar: boolean;
}

export type Valores = Record<string, string | number | boolean | null>;

export const fetchCatalogo = (tema: Tema, silent = false) => http.get<CatalogoTema>(`/consola/comandos?tema=${tema}`, { silent });
export const fetchOperaciones = (tema: Tema) => http.get<{ operaciones: Operacion[] }>(`/consola/operaciones?tema=${tema}`, { silent: true });
export const fetchOperacion = (id: number) => http.get<Operacion>(`/consola/operaciones/${id}`, { silent: true });
export const solicitarComando = (comando: string, parametros: Valores) =>
  http.post<{ id: number; operacion: Operacion }>("/consola/operaciones", { comando, parametros: limpiar(parametros) });
export const cancelarOperacion = (id: number) => request<Operacion>(`/consola/operaciones/${id}/cancelar`, { method: "POST", body: {} });

/** Sin los vacíos ni los `false`: el backend los toma como «no se pasa». */
export function limpiar(valores: Valores): Valores {
  return Object.fromEntries(Object.entries(valores).filter(([, v]) => v !== null && v !== "" && v !== false));
}

/** Los valores iniciales del formulario de un comando. */
export function valoresIniciales(c: Comando): Valores {
  return Object.fromEntries(c.parametros.map((p) => [p.nombre, p.tipo === "bool" ? false : null]));
}

/** Lo que falta para poder correrlo (los requeridos vacíos). */
export function faltantes(c: Comando, valores: Valores): string[] {
  return c.parametros.filter((p) => p.requerido && (valores[p.nombre] === null || valores[p.nombre] === "" || valores[p.nombre] === undefined)).map((p) => p.etiqueta);
}

/** La línea de consola con los valores elegidos: `bin/console app:x 2026-12-01 --reparar`. */
export function lineaConValores(c: Comando, valores: Valores): string {
  const partes = ["bin/console", c.comando];
  for (const p of c.parametros) {
    const v = valores[p.nombre];
    if (v === null || v === undefined || v === "" || v === false) continue;
    if (p.nombre.startsWith("--")) partes.push(p.tipo === "bool" ? p.nombre : `${p.nombre}=${String(v)}`);
    else partes.push(String(v));
  }
  return partes.join(" ");
}

/** Un comando peligroso se confirma escribiendo su nombre corto (lo que va después del último «:»). */
export const palabraDeConfirmacion = (c: Comando) => c.comando.split(":").pop() ?? c.comando;

/** Agrupa por `grupo`, en el orden en que aparecen. */
export function agrupar<T extends { grupo: string }>(lista: T[]): { grupo: string; items: T[] }[] {
  const grupos = new Map<string, T[]>();
  for (const item of lista) grupos.set(item.grupo, [...(grupos.get(item.grupo) ?? []), item]);
  return [...grupos].map(([grupo, items]) => ({ grupo, items }));
}

export const viva = (o: Operacion) => o.estado === "en_cola" || o.estado === "corriendo";

export const ESTADO: Record<EstadoOperacion, { etiqueta: string; severidad: "info" | "success" | "danger" | "secondary" | "warn" }> = {
  en_cola: { etiqueta: "En cola", severidad: "secondary" },
  corriendo: { etiqueta: "Corriendo", severidad: "info" },
  ok: { etiqueta: "Terminó bien", severidad: "success" },
  error: { etiqueta: "Falló", severidad: "danger" },
  cancelada: { etiqueta: "Cancelada", severidad: "secondary" },
  interrumpida: { etiqueta: "Interrumpida", severidad: "warn" },
};

export const RIESGO: Record<Riesgo, { etiqueta: string; severidad: "secondary" | "warn" | "danger"; icono: string }> = {
  lectura: { etiqueta: "Solo informa", severidad: "secondary", icono: "visibility-outline" },
  cambia: { etiqueta: "Cambia datos", severidad: "warn", icono: "edit-outline" },
  peligroso: { etiqueta: "Delicado", severidad: "danger", icono: "warning-outline" },
};

/** Parámetros de una operación para mostrarlos: «dia 2026-12-01 · --reparar». */
export function describirParametros(parametros: Record<string, unknown>): string {
  return Object.entries(parametros)
    .filter(([, v]) => v !== null && v !== false && v !== "")
    .map(([k, v]) => (v === true ? k : `${k} ${String(v)}`))
    .join(" · ");
}
