import { describe, expect, it } from "vitest";
import { describirResumen, duracion, nuncaCorrio, salud, type EstadoTarea } from "./tareas.ts";

const tarea = (extra: Partial<EstadoTarea> = {}): EstadoTarea => ({
  codigo: "purgar_venta",
  nombre: "Borrar reservas web vencidas",
  cuando: "Cada minuto",
  ultimoInicio: null,
  ultimoFin: null,
  ultimoExito: null,
  duracionMs: null,
  resultado: null,
  error: null,
  resumen: null,
  corridas: 0,
  fallosSeguidos: 0,
  detenida: false,
  ...extra,
});

describe("programador de tareas", () => {
  it("la salud de una tarea", () => {
    expect(salud(tarea())).toBe("sin-correr");
    expect(salud(tarea({ ultimoExito: "2026-10-29T06:00:00-06:00", resultado: "ok" }))).toBe("bien");
    expect(salud(tarea({ ultimoExito: "2026-10-29T06:00:00-06:00", resultado: "error" }))).toBe("error");
    expect(salud(tarea({ resultado: "error", detenida: true }))).toBe("detenida");
  });

  it("sabe cuando el programador nunca corrió", () => {
    expect(nuncaCorrio([tarea(), tarea()])).toBe(true);
    expect(nuncaCorrio([tarea(), tarea({ ultimoInicio: "2026-10-29T06:00:00-06:00" })])).toBe(false);
    expect(nuncaCorrio([])).toBe(false);
  });

  it("describe el resumen y la duración", () => {
    expect(describirResumen({ reservas: 2, ventas: 0 })).toBe("reservas 2 · ventas 0");
    expect(describirResumen({ apagada: true })).toBe("apagada");
    expect(describirResumen({ resumen_diario: { enviados: 3 } })).toBe("resumen_diario: enviados 3");
    expect(describirResumen(null)).toBe("");
    expect(duracion(820)).toBe("820 ms");
    expect(duracion(12_400)).toBe("12 s");
    expect(duracion(75_300)).toBe("1 min 15 s");
  });
});

import { escribirIntervalo, intervaloLegible, leerIntervalo, proximaCorrida, segundos, validarPlan, type TareaProgramada } from "./tareas.ts";

describe("ajustes del programador", () => {
  it("la salud considera pausa, corrida en curso e interrumpida", () => {
    expect(salud(tarea({ pausada: true, detenida: false }))).toBe("pausada");
    expect(salud(tarea({ enCurso: true, pausada: true }))).toBe("en-curso");
    expect(salud(tarea({ interrumpida: true }))).toBe("interrumpida");
  });

  it("lee y escribe intervalos como el backend", () => {
    expect(leerIntervalo("10 minutes")).toEqual({ cantidad: 10, unidad: "minute" });
    expect(leerIntervalo("1 day")).toEqual({ cantidad: 1, unidad: "day" });
    expect(leerIntervalo("pronto")).toBeNull();
    expect(escribirIntervalo({ cantidad: 1, unidad: "hour" })).toBe("1 hour");
    expect(escribirIntervalo({ cantidad: 6, unidad: "hour" })).toBe("6 hours");
    expect(segundos({ cantidad: 2, unidad: "day" })).toBe(172_800);
    expect(intervaloLegible("15 minutes")).toBe("15 minutos");
    expect(intervaloLegible("1 day")).toBe("1 día");
  });

  it("valida el plan con el criterio del backend", () => {
    const min = (n: number) => ({ cantidad: n, unidad: "minute" as const });
    expect(validarPlan(min(1), min(15), null)).toBeNull();
    expect(validarPlan(min(30), min(15), null)).toMatch(/mayor que la frecuencia/);
    expect(validarPlan(min(30), min(30), null)).toMatch(/mayor que la frecuencia/);
    expect(validarPlan({ cantidad: 40, unidad: "day" }, { cantidad: 41, unidad: "day" }, null)).toMatch(/31 días/);
    expect(validarPlan(min(1), min(15), "7:5")).toMatch(/HH:MM/);
    expect(validarPlan(min(1), min(15), "07:05")).toBeNull();
  });

  it("estima la próxima corrida", () => {
    const base = { ...tarea({ ultimoInicio: "2026-12-07T10:00:00Z" }), plan: { activa: true, frecuencia: "10 minutes", hora: null, tolerancia: "1 hour", parametros: {}, proxima: null } } as unknown as TareaProgramada;
    expect(proximaCorrida(base, new Date("2026-12-07T10:25:00Z"))?.toISOString()).toBe("2026-12-07T10:30:00.000Z");
    expect(proximaCorrida({ ...base, plan: { ...base.plan, proxima: "2026-12-08T03:45:00Z" } }, new Date())?.toISOString()).toBe("2026-12-08T03:45:00.000Z");
    expect(proximaCorrida({ ...base, plan: { ...base.plan, activa: false } }, new Date())).toBeNull();
  });
});
