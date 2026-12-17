/** Transporte de `/api/programador` (tareas, colas y trabajos fallidos). */
import { http, request } from "#lib/api/http.ts";
import type { CambioTarea, Cola, Corrida, EstadoProgramador, Fallido, TareaProgramada } from "#lib/dominio/programador/tareas.ts";

const BASE = "/programador";

export const fetchProgramador = (silent = false) => http.get<EstadoProgramador>(`${BASE}/tareas`, { silent });
export const ejecutarTarea = (codigo: string) => http.post<{ encolada: string }>(`${BASE}/tareas/${codigo}/ejecutar`, {});
export const ajustarTarea = (codigo: string, cambio: CambioTarea) => request<TareaProgramada>(`${BASE}/tareas/${codigo}`, { method: "PUT", body: cambio });
export const restablecerTarea = (codigo: string) => request<TareaProgramada>(`${BASE}/tareas/${codigo}/ajustes`, { method: "DELETE" });
export const detenerTarea = (codigo: string) => http.post<TareaProgramada & { quitadosDeLaCola: number }>(`${BASE}/tareas/${codigo}/detener`, {});
export const fetchHistorial = (codigo: string, limite = 100) => http.get<{ corridas: Corrida[] }>(`${BASE}/tareas/${codigo}/historial?limite=${limite}`);
export const fetchColas = () => http.get<{ colas: Cola[]; fallidos: Fallido[] }>(`${BASE}/colas`);
export const reintentarFallido = (id: string) => http.post<{ ok: boolean }>(`${BASE}/fallidos/${id}/reintentar`, {});
export const descartarFallido = (id: string) => request<{ ok: boolean }>(`${BASE}/fallidos/${id}`, { method: "DELETE" });
export const todosLosFallidos = (accion: "reintentar" | "descartar") => http.post<{ procesados: number }>(`${BASE}/fallidos`, { accion });
