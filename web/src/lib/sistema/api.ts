/** `GET /api/sistema`: el servidor visto desde la administración. */
import { http } from "#lib/api/http.ts";
import type { EstadoSistema } from "#lib/dominio/sistema/formato.ts";

export const fetchSistema = (silent = false) => http.get<EstadoSistema>("/sistema", { silent });
