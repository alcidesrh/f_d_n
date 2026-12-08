/** El servidor visto desde la administración (`GET /api/sistema`, ADR-081) y su formato. */
import { http } from "@/core/http";
import type { Cola } from "@/core/programador/tareas";

export interface Migracion {
  version: string;
  descripcion: string | null;
  aplicada?: string | null;
}

export interface EstadoSistema {
  aplicacion: {
    entorno: string;
    debug: boolean;
    php: string;
    symfony: string;
    zonaHoraria: string;
    horaServidor: string;
    memoriaLimite: string;
    extensiones: { nombre: string; cargada: boolean }[];
    servidor: string;
  };
  base: {
    version: string;
    nombre: string;
    tamano: number;
    conexiones: { estado: string; cantidad: number }[];
    maxConexiones: number;
    tablas: { tabla: string; filas: number; tamano: number }[];
  };
  migraciones: {
    enCodigo: number;
    aplicadas: number;
    pendientes: Migracion[];
    ultimas: Migracion[];
    desconocidas: string[];
    sinTabla: boolean;
  };
  colas: Cola[];
}

export const fetchSistema = (silent = false) => http.get<EstadoSistema>("/sistema", { silent });

/** 1536 → «1,5 KB»; 3_221_225_472 → «3 GB». */
export function bytes(n: number): string {
  const unidades = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < unidades.length - 1) {
    v /= 1024;
    i++;
  }
  return `${new Intl.NumberFormat("es-GT", { maximumFractionDigits: v < 10 && i > 0 ? 1 : 0 }).format(v)} ${unidades[i]}`;
}

/** Fecha corta para tablas: «7 dic 17:55». */
export const fechaCorta = (iso: string | null | undefined) =>
  iso ? new Intl.DateTimeFormat("es-GT", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(iso)) : "—";

/** Versión de una migración («Version20261207120000») → «7 dic 2026 12:00». */
export function fechaDeVersion(version: string): string {
  const m = /Version(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})/.exec(version);
  if (!m) return version;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  return new Intl.DateTimeFormat("es-GT", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(d);
}
