/** Transporte de la sincronización con el sistema anterior (`/api/sincronizacion`). */
import { http, request } from "#lib/api/http.ts";
import type { CambioPendiente, EstadoAdministracion, EstadoLegado } from "#lib/dominio/sincronizacion/administracion.ts";
import type { EstadoSincronizacion } from "#lib/dominio/sincronizacion/reglas.ts";

const BASE = "/sincronizacion/administracion";

export const fetchEstado = (silent = true) => http.get<EstadoSincronizacion>("/sincronizacion", { silent });
export const cambiar = (activo: boolean) => request<EstadoSincronizacion & { aviso: string | null }>("/sincronizacion", { method: "PUT", body: { activo } });
export const fetchAdministracion = (silent = false) => http.get<EstadoAdministracion>(BASE, { silent });
export const fetchLegado = () => http.get<EstadoLegado>(`${BASE}/legado`, { silent: true });
export const fetchPendientes = (conError: boolean) => http.get<{ pendientes: CambioPendiente[] }>(`${BASE}/pendientes?conError=${conError ? 1 : 0}`);
export const reintentarPendientes = (ids: number[] | null) => http.post<{ reintentados: number }>(`${BASE}/pendientes/reintentar`, ids === null ? {} : { ids });
export const descartarPendientes = (ids: number[]) => http.post<{ descartados: number }>(`${BASE}/pendientes/descartar`, { ids });
export const correrAhora = (accion: "ciclo" | "barrido") => http.post<{ encolada: string }>(`${BASE}/correr`, { accion });
export const cambiarSiFalla = (modo: "permitir" | "bloquear") => request<EstadoLegado>(`${BASE}/si-falla`, { method: "PUT", body: { modo } });
