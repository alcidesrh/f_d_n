/**
 * La sincronización desde la administración (`/api/sincronizacion/administracion`,
 * ADR-042, ADR-081): estado completo, lo del legado (con las instancias de FDN
 * que lo leen, ADR-084), los cambios que esperan y las acciones que no son
 * comandos largos.
 */
import { http, request } from "@/core/http";
import type { EstadoSincronizacion } from "./reglas";

const BASE = "/sincronizacion/administracion";

export interface ConfiguracionSincronizacion {
  soloTraer: boolean;
  /** `SINCRONIZACION_INSTANCIA`: el nombre de esta instancia en el legado. */
  instancia: string;
  instanciaValida: boolean;
  urlFdn: string;
  claveConfigurada: boolean;
  usuarioLegado: string | null;
  servidorLegado: string;
  baseLegado: string;
  geografiaOrigenConfigurado: boolean;
}

export interface EstadoAdministracion extends Partial<EstadoSincronizacion> {
  barridoEn?: string | null;
  activo: boolean;
  instalada: boolean;
  configuracion: ConfiguracionSincronizacion;
  pendientesAqui: { total: number; conError: number; agotados: number; masViejo: string | null } | null;
  precompras: { boletos: number; ventas: number };
  maxIntentos: number;
}

/** Una instancia de FDN que lee el legado, con lo que espera en su cola (ADR-084). */
export interface InstanciaLegado {
  nombre: string;
  activa: boolean;
  soloTraer: boolean;
  principal: boolean;
  alta: string | null;
  /** Último latido (cada ciclo). */
  vistoEn: string | null;
  versionCodigo: number | null;
  bajaEn: string | null;
  motivoBaja: string | null;
  pendientes: number;
  conError: number;
  agotados: number;
  masViejo: string | null;
}

export interface EstadoLegado {
  accesible: boolean;
  error?: string;
  instalado?: boolean;
  activo?: boolean;
  siFalla?: "permitir" | "bloquear";
  urlFdn?: string | null;
  claveConfigurada?: boolean;
  /** null: no hay clave de un lado o del otro para comparar. */
  claveCoincide?: boolean | null;
  triggers?: number;
  pendientes?: number;
  pendientesConError?: number;
  pendienteMasViejo?: string | null;
  /** Versión del esquema de la sincronización en el legado (0 sin instalar) y la que espera este código. */
  version?: number;
  versionCodigo?: number;
  /** La instancia principal (la única que escribe allá); null sin principal. */
  principal?: string | null;
  instancia?: string;
  instancias?: InstanciaLegado[];
  ms: number;
}

export interface CambioPendiente {
  id: number;
  entidad: string;
  registroId: number;
  creadoEn: string;
  intentos: number;
  error: string | null;
  /** Llegó al máximo de intentos: el ciclo ya no lo reintenta solo. */
  agotado: boolean;
}

export const fetchAdministracion = (silent = false) => http.get<EstadoAdministracion>(BASE, { silent });
export const fetchLegado = () => http.get<EstadoLegado>(`${BASE}/legado`, { silent: true });
export const fetchPendientes = (conError: boolean) => http.get<{ pendientes: CambioPendiente[] }>(`${BASE}/pendientes?conError=${conError ? 1 : 0}`);
export const reintentarPendientes = (ids: number[] | null) => http.post<{ reintentados: number }>(`${BASE}/pendientes/reintentar`, ids === null ? {} : { ids });
export const descartarPendientes = (ids: number[]) => http.post<{ descartados: number }>(`${BASE}/pendientes/descartar`, { ids });
export const correrAhora = (accion: "ciclo" | "barrido") => http.post<{ encolada: string }>(`${BASE}/correr`, { accion });
export const cambiarSiFalla = (modo: "permitir" | "bloquear") => request<EstadoLegado>(`${BASE}/si-falla`, { method: "PUT", body: { modo } });

/** Lo que conviene revisar de la configuración, en palabras. */
export function avisosConfiguracion(e: EstadoAdministracion, legado: EstadoLegado | null): string[] {
  const avisos: string[] = [];
  const c = e.configuracion;
  if (!e.instalada) avisos.push("Faltan las tablas sync_* de aquí: aplique las migraciones pendientes (pantalla Sistema).");
  if (!c.instanciaValida)
    avisos.push(c.instancia ? `SINCRONIZACION_INSTANCIA («${c.instancia}») no es válida: minúsculas, dígitos, - y _, hasta 40.` : "Falta SINCRONIZACION_INSTANCIA: el nombre de esta instancia en el legado (p. ej. vps o laptop). Sin él no sincroniza.");
  if (!c.soloTraer && !c.claveConfigurada) avisos.push("SINCRONIZACION_CLAVE está vacía: el legado no podrá llamar aquí.");
  if (!c.soloTraer && !c.urlFdn) avisos.push("SINCRONIZACION_URL_FDN está vacía: el legado no sabrá a dónde llamar.");
  if (!c.soloTraer && !c.usuarioLegado) avisos.push("Sin SINCRONIZACION_USUARIO_LEGADO, la factura pendiente de los boletos sin usuario del legado (los de la página) no se escribe allá.");
  if (legado?.accesible && legado.instalado === false) avisos.push("El legado no tiene las tablas ni los triggers de la sincronización: instálelos (más abajo, «Instalar o quitar en el legado»).");
  const principal = esPrincipal(e, legado);
  if (legado?.claveCoincide === false && principal) avisos.push("La clave guardada en el legado no es la de aquí: vuelva a instalar para copiarla.");
  if (legado?.accesible && legado.instalado && legado.version !== undefined && legado.versionCodigo !== undefined) {
    if (legado.version !== legado.versionCodigo)
      avisos.push(
        legado.version < legado.versionCodigo
          ? `El legado tiene la versión ${legado.version} de la sincronización y este código espera la ${legado.versionCodigo}: instálela desde la principal.`
          : `El legado tiene la versión ${legado.version} de la sincronización y este código espera la ${legado.versionCodigo}: actualice el código de esta instancia.`,
      );
    else if (!c.soloTraer && legado.principal !== c.instancia)
      avisos.push(`Esta instancia («${c.instancia || "sin nombre"}») no es la principal del legado («${legado.principal ?? "ninguna"}»): no escribe allá. Si solo debe traer, ponga SINCRONIZACION_SOLO_TRAER=1.`);
    else if (c.soloTraer) {
      const mia = legado.instancias?.find((i) => i.nombre === c.instancia);
      if (!mia) avisos.push("Esta instancia no está dada de alta en el legado: app:sincronizacion:instancia alta (lo hace make copia-vps).");
      else if (!mia.activa) avisos.push(`Esta instancia está de baja en el legado${mia.motivoBaja ? ` (${mia.motivoBaja})` : ""}: rehaga la copia con make copia-vps.`);
    }
  }
  if (legado?.accesible && legado.instalado && legado.activo !== e.activo && principal)
    avisos.push(`El interruptor no coincide: aquí está ${e.activo ? "encendida" : "apagada"} y en el legado ${legado.activo ? "encendida" : "apagada"}. Cámbielo otra vez para alinearlos.`);
  return avisos;
}

/** Esta instancia escribe en el legado: no es «solo traer» y es la principal (o el legado no dice cuál, versión 1). */
export function esPrincipal(e: EstadoAdministracion, legado: EstadoLegado | null): boolean {
  if (e.configuracion.soloTraer) return false;
  return !legado?.instalado || legado.principal === undefined || legado.principal === null || legado.principal === e.configuracion.instancia;
}
