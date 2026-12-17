/** Transporte de `/api/consola` (catálogo por tema y operaciones en segundo plano). */
import { http, request } from "#lib/api/http.ts";
import { limpiar, type CatalogoTema, type Operacion, type Tema, type Valores } from "#lib/dominio/consola/comandos.ts";

export const fetchCatalogo = (tema: Tema, silent = false) => http.get<CatalogoTema>(`/consola/comandos?tema=${tema}`, { silent });
export const fetchOperacion = (id: number) => http.get<Operacion>(`/consola/operaciones/${id}`, { silent: true });
export const solicitarComando = (comando: string, parametros: Valores) =>
  http.post<{ id: number; operacion: Operacion }>("/consola/operaciones", { comando, parametros: limpiar(parametros) });
export const cancelarOperacion = (id: number) => request<Operacion>(`/consola/operaciones/${id}/cancelar`, { method: "POST", body: {} });
